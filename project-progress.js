(() => {
  'use strict';

  const owner = 'wakeupat4ann';
  const apiOrigin = 'https://api.github.com';
  const webOrigin = 'https://github.com';
  const pageSize = 12;
  const safeRepoName = /^[a-z0-9._-]{1,100}$/i;
  const dateFormat = new Intl.DateTimeFormat('en-US', {
    timeZone: 'Asia/Ho_Chi_Minh',
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  });
  const academic = /\b(?:COMP|MATH|STAT|CSCI|CS|ML|DS|ENGR|EECS|ECON|BUS|FIN|PHYS|CHEM)\s*-?\s*\d{3,4}[A-Z]?\b|\b(?:course(?:work|\s*code)?|syllabus|semester|homework|assignment|lab\s+exercise|final\s+exam|academic\s+year|subject\s+code|gpa|grades?|marks?|score|transcript|rubric)\b|\b\d+(?:\.\d+)?\s*\/\s*(?:4(?:\.0)?|10|100)\b/i;
  const sensitive = /@|https?:|\bwww\.|\b(?:secret|credential|password|passphrase|access\s+token|api\s+key|private\s+key|student\s*(?:id|number))s?\b|\.env\b|\b\d{7,}\b|\b[a-z0-9_-]{28,}\b/i;

  function element(tag, className, text = '') {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text) node.textContent = text;
    return node;
  }

  function status(message, error = false) {
    const node = element('p', error ? 'progress-status is-error' : 'progress-status', message);
    node.setAttribute('role', 'status');
    return node;
  }

  function publicTitle(value) {
    if (typeof value !== 'string') return '';
    const title = value.split(/\r?\n/, 1)[0].normalize('NFKC').replace(/\s+/g, ' ').trim();
    if (!title || title.length > 140 || /[<>]|\p{C}/u.test(title)
      || academic.test(title) || sensitive.test(title)) return '';
    if (/[^\u0000-\u007f]/u.test(title)
      && Array.from(title).some((character) => character.codePointAt(0) > 127 && /\p{L}/u.test(character))) return '';
    if (/\b(?:them|cap nhat|sua loi|hoan thanh|bai tap|mon hoc|do an|tien do|chinh sua)\b/i.test(title)) return '';
    return title;
  }

  function validDate(value) {
    if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}T/.test(value)) return null;
    const milliseconds = Date.parse(value);
    return Number.isFinite(milliseconds) ? new Date(milliseconds) : null;
  }

  function milestoneRows(items, repoLink) {
    return items.flatMap((item) => {
      if (!item || !['open', 'closed'].includes(item.state)) return [];
      const closed = item.state === 'closed';
      const referenceDate = closed ? validDate(item.closed_at) : validDate(item.due_on);
      const date = referenceDate || validDate(item.created_at);
      if (!date) return [];
      const title = publicTitle(item.title);
      const total = Number.isSafeInteger(item.open_issues) && item.open_issues >= 0
        && Number.isSafeInteger(item.closed_issues) && item.closed_issues >= 0
        ? item.open_issues + item.closed_issues : 0;
      const meta = total > 0 ? `${item.closed_issues} of ${total} tracked items closed` : '';
      const url = repoLink && title && Number.isSafeInteger(item.number) && item.number > 0
        ? `${repoLink}/milestone/${item.number}` : '';
      return [{
        date,
        dateLabel: referenceDate ? (closed ? 'Closed' : 'Due') : 'Created',
        title: title || 'Milestone',
        tag: closed ? 'Closed' : 'Open',
        meta,
        url,
      }];
    }).sort((a, b) => b.date - a.date);
  }

  function releaseRows(items, repoLink) {
    return items.flatMap((item) => {
      if (!item || item.draft !== false) return [];
      const date = validDate(item.published_at);
      if (!date) return [];
      const name = publicTitle(item.name);
      const tag = publicTitle(item.tag_name);
      const safeTag = tag && /^[a-z0-9][a-z0-9._-]{0,79}$/i.test(tag);
      const nameWasRedacted = item.name && !name;
      const url = repoLink && safeTag && !nameWasRedacted ? `${repoLink}/releases/tag/${encodeURIComponent(tag)}` : '';
      return [{date, title: name || tag || 'Published release', tag: item.prerelease === true ? 'Pre-release' : '', url}];
    }).sort((a, b) => b.date - a.date);
  }

  function commitRows(items, repoLink) {
    return items.flatMap((item) => {
      const date = validDate(item?.commit?.committer?.date);
      if (!date || !/^(?:[a-f0-9]{40}|[a-f0-9]{64})$/i.test(item.sha)) return [];
      const title = publicTitle(item.commit.message);
      const url = repoLink && title ? `${repoLink}/commit/${item.sha}` : '';
      return [{date, key: item.sha, title: title || 'Development update', url}];
    }).sort((a, b) => b.date - a.date);
  }

  function group(title) {
    const section = element('section', 'progress-group');
    const list = element('ol', 'progress-list');
    section.append(element('h5', 'progress-heading', title), list);
    return {section, list};
  }

  function appendEntries(list, entries) {
    for (const entry of entries) {
      const item = element('li', 'progress-item');
      const date = element('time', 'progress-date', dateFormat.format(entry.date));
      date.dateTime = entry.date.toISOString();
      if (entry.dateLabel) date.setAttribute('aria-label', `${entry.dateLabel} ${date.textContent}`);

      const info = element('div', 'progress-item-content');
      const title = element(entry.url ? 'a' : 'span', 'progress-item-title', entry.title);
      if (entry.url) title.href = entry.url;
      info.append(title);
      if (entry.tag) info.append(element('span', 'progress-tag', entry.tag));
      if (entry.meta) info.append(element('span', 'progress-meta', entry.meta));
      item.append(date, info);
      list.append(item);
    }
  }

  function boundedSignal(signal) {
    const controller = new AbortController();
    const abort = () => controller.abort();
    if (signal?.aborted) abort();
    else signal?.addEventListener('abort', abort, {once: true});
    const timer = setTimeout(abort, 12000);
    return {
      signal: controller.signal,
      dispose() {
        clearTimeout(timer);
        signal?.removeEventListener('abort', abort);
      },
    };
  }

  async function request(url, signal, emptyStatus) {
    try {
      const response = await fetch(url, {
        signal,
        cache: 'no-store',
        credentials: 'omit',
        redirect: 'error',
        referrerPolicy: 'no-referrer',
      });
      if (response.status === 404) return {state: 'hidden'};
      if (response.status === 403 || response.status === 429) return {state: 'limited'};
      if (response.status === emptyStatus) return {state: 'ready', data: [], hasMore: false};
      if (!response.ok) return {state: 'error'};
      return {
        state: 'ready',
        data: await response.json(),
        hasMore: /rel\s*=\s*["']?next\b/i.test(response.headers.get('Link') || ''),
      };
    } catch {
      return {state: 'error'};
    }
  }

  function publicRepository(result, name, project) {
    const repo = result.data;
    if (result.state !== 'ready' || repo?.private !== false
      || (repo.visibility && repo.visibility !== 'public')
      || repo.owner?.login?.toLowerCase() !== owner
      || repo.name?.toLowerCase() !== name.toLowerCase()) return false;
    const expectedId = project.repoId ?? /^repo-(\d+)$/.exec(project.id)?.[1];
    return expectedId == null || String(repo.id) === String(expectedId);
  }

  function unavailable(container) {
    container.replaceChildren(status('Public progress is unavailable for this project.', true));
  }

  function addHistoryControls(container, section, list, api, repoLink, initial, entries, signal) {
    if (!repoLink && !initial.hasMore) return;
    const controls = element('div', 'progress-actions');
    if (repoLink) {
      const source = element('a', 'progress-source', 'Full commit history on GitHub');
      source.href = `${repoLink}/commits/`;
      controls.append(source);
    }
    if (initial.hasMore) {
      const button = element('button', 'progress-more', 'Show older commits');
      button.type = 'button';
      const feedback = status('');
      feedback.hidden = true;
      controls.append(button, feedback);
      const knownCommits = new Set(entries.map((entry) => entry.key));
      let page = 1;

      button.addEventListener('click', async () => {
        if (button.disabled || signal?.aborted) return;
        button.disabled = true;
        button.textContent = 'Loading commits…';
        feedback.hidden = true;
        const limited = boundedSignal(signal);
        const result = await request(`${api}/commits?per_page=${pageSize}&page=${page + 1}`, limited.signal, 409);
        limited.dispose();
        if (signal?.aborted) return;
        if (result.state === 'hidden') {
          unavailable(container);
          return;
        }
        if (result.state !== 'ready' || !Array.isArray(result.data)) {
          feedback.textContent = result.state === 'limited'
            ? 'GitHub temporarily limited requests. Try again later.'
            : 'Older commits could not load. Try again.';
          feedback.hidden = false;
        } else {
          page += 1;
          const olderEntries = commitRows(result.data, repoLink).filter((entry) => {
            if (knownCommits.has(entry.key)) return false;
            knownCommits.add(entry.key);
            return true;
          });
          appendEntries(list, olderEntries);
          if (!result.hasMore) {
            button.hidden = true;
            feedback.textContent = 'No more commits.';
          } else {
            feedback.textContent = olderEntries.length
              ? `${olderEntries.length} older commits loaded.`
              : 'No additional commits on this page.';
          }
          feedback.hidden = false;
        }
        button.textContent = 'Show older commits';
        button.disabled = false;
      });
    }
    section.append(controls);
  }

  async function render(container, project, signal) {
    if (signal?.aborted) return;
    const name = project?.apiName;
    if (typeof name !== 'string' || !safeRepoName.test(name) || /^\.{1,2}$/.test(name)) {
      unavailable(container);
      return;
    }
    container.replaceChildren(status('Loading project progress…'));
    const path = `/${owner}/${encodeURIComponent(name)}`;
    const api = `${apiOrigin}/repos${path}`;
    const repoLink = project.url === `${webOrigin}${path}` ? project.url : '';
    const limited = boundedSignal(signal);
    let [metadata, milestones, releases, commits] = await Promise.all([
      request(api, limited.signal),
      request(`${api}/milestones?state=all&sort=due_on&direction=desc&per_page=8`, limited.signal, 410),
      request(`${api}/releases?per_page=8`, limited.signal),
      request(`${api}/commits?per_page=${pageSize}`, limited.signal, 409),
    ]);
    if (metadata.data?.has_issues === false && milestones.state === 'hidden') {
      milestones = {state: 'ready', data: []};
    }
    const eventResults = [milestones, releases, commits];
    if (publicRepository(metadata, name, project) && eventResults.some((result) => result.state === 'hidden')) {
      metadata = await request(api, limited.signal);
    }
    limited.dispose();
    if (signal?.aborted) return;

    if (metadata.state === 'hidden' || (metadata.state === 'ready' && !publicRepository(metadata, name, project))) {
      unavailable(container);
      return false;
    }
    if (!publicRepository(metadata, name, project)) {
      const message = metadata.state === 'limited'
        ? 'GitHub temporarily limited requests. Try again later.'
        : 'Public progress could not be verified.';
      container.replaceChildren(status(message, true));
      return;
    }

    const content = element('div', 'progress-groups');
    const toGroup = [
      [milestones, milestoneRows, 'Milestones'],
      [releases, releaseRows, 'Releases'],
      [commits, commitRows, 'Recent commits'],
    ];
    let incomplete = false;
    for (const [result, convert, heading] of toGroup) {
      if (result.state !== 'ready' || !Array.isArray(result.data)) {
        incomplete = true;
        continue;
      }
      const entries = convert(result.data, repoLink);
      if (!entries.length && !(result === commits && result.hasMore)) continue;
      const {section, list} = group(heading);
      appendEntries(list, entries);
      if (result === commits) addHistoryControls(container, section, list, api, repoLink, result, entries, signal);
      content.append(section);
    }

    if (content.childElementCount) {
      container.replaceChildren(content);
      if (incomplete) container.append(status('Some GitHub activity could not load.'));
    } else {
      const message = eventResults.some((result) => result.state === 'limited')
        ? 'GitHub temporarily limited requests. Try again later.'
        : incomplete ? 'GitHub activity could not load.' : 'No public milestones, releases, or commits yet.';
      container.replaceChildren(status(message, incomplete));
    }
  }

  window.portfolioProgress = Object.freeze({render});
})();
