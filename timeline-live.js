(() => {
  'use strict';

  const owner = 'wakeupat4ann';
  const githubOrigin = 'https://github.com';
  const publicReposUrl = new URL(`https://api.github.com/users/${owner}/repos`);
  publicReposUrl.search = new URLSearchParams({
    type: 'owner',
    sort: 'created',
    direction: 'desc',
    per_page: '100',
  });
  const countsUrl = new URL('./timeline-counts.json', document.baseURI);
  const refreshInterval = 5 * 60 * 1000;
  const localDate = new Intl.DateTimeFormat('en-US', {
    timeZone: 'Asia/Ho_Chi_Minh',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  });
  const monthLabels = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const courseCode = /\b(?:COMP|MATH|STAT|CSCI|CS|ML|DS|ENGR|EECS|ECON|BUS|FIN|PHYS|CHEM)(?:\s*-?\s*)\d{3,4}[A-Z]?\b/gi;
  const coursework = /\b(?:course(?:work|\s*code)?|syllabus|semester|homework|assignment|lab\s+exercise|final\s+exam|academic\s+year|subject\s+code)\b/i;
  const marks = /\b(?:gpa|cumulative\s+grade|academic\s+record|transcript|exam\s+(?:marks?|score))\b|\bgrade\s*[:=]\s*[\da-f]|\b\d+(?:\.\d+)?\s*\/\s*(?:4(?:\.0)?|10|100)\b/i;
  const timestamp = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?Z$/;
  const safeGitHubName = /^[a-z0-9._-]{1,100}$/i;
  const mounts = {
    timeline: document.getElementById('timeline-content'),
    status: document.getElementById('timeline-status'),
    count: document.getElementById('repo-count'),
    profile: document.getElementById('profile-projects'),
    profileStatus: document.getElementById('profile-status'),
    map: document.getElementById('map-nodes'),
    mapTitle: document.getElementById('map-title'),
    mapSummary: document.getElementById('map-summary'),
    mapLink: document.getElementById('map-link'),
  };

  if (!mounts.timeline && !mounts.profile && !mounts.map) return;

  let inFlight = null;
  let requestedAt = 0;
  let checkedInitialAnchor = false;
  let expandedProjectId = null;
  let activeProgress = null;
  const projectRows = new Map();

  function textElement(tag, text, className) {
    const element = document.createElement(tag);
    if (className) element.className = className;
    if (text) element.textContent = text;
    return element;
  }

  function cleanText(value) {
    return typeof value === 'string'
      ? value.normalize('NFKC').replace(/\s+/g, ' ').replace(/\p{C}/gu, '').trim()
      : '';
  }

  function plainRepoName(name) {
    return name.replace(/[_-]+/g, ' ').replace(/([a-z])([A-Z][a-z])/g, '$1 $2').trim();
  }

  function hideAcademicText(text) {
    const withoutCodes = text.replace(courseCode, ' ');
    return withoutCodes !== text || coursework.test(text) || marks.test(text);
  }

  function usePublicDescription(text) {
    if (hideAcademicText(text) || /https?:\/\/|\bwww\./i.test(text)) return false;
    if (Array.from(text).some((letter) => letter.codePointAt(0) > 127 && /\p{L}/u.test(letter))) return false;
    if (/\b(?:du an|hoc may|he thong|mo hinh|giai phap|thu nghiem|tieng viet|mon hoc)\b/i.test(text)) return false;
    const vietnameseWords = text.toLowerCase().match(/\b(?:cua|nhung|duoc|trong|cac|khong|nhieu|nhat|deu|dang|nguyen|tinh|viet|mot)\b/g);
    return new Set(vietnameseWords ?? []).size < 2;
  }

  function privateProjectCount(snapshot, repos) {
    const remainder = new Map(Object.entries(snapshot.buckets));
    for (const repo of repos) {
      if (repo.created > snapshot.capturedAt) continue;
      if (remainder.has(repo.month)) {
        remainder.set(repo.month, Math.max(0, remainder.get(repo.month) - 1));
      }
    }
    return remainder;
  }

  function displayDate(created) {
    const parts = Object.fromEntries(localDate.formatToParts(created).map(({ type, value }) => [type, value]));
    return {
      year: parts.year,
      iso: `${parts.year}-${parts.month}-${parts.day}`,
      label: `${monthLabels[Number(parts.month) - 1]} ${Number(parts.day)}`,
    };
  }

  function repoProject(repo) {
    if (repo?.private !== false || repo.owner?.login?.toLowerCase() !== owner) return null;
    if (repo.visibility && repo.visibility !== 'public') return null;
    if (!Number.isSafeInteger(repo.id) || !timestamp.test(repo.created_at)) return null;
    const created = Date.parse(repo.created_at);
    if (!Number.isFinite(created)) return null;

    const rawName = cleanText(repo.name);
    const plainName = plainRepoName(rawName);
    const rawDescription = cleanText(repo.description);
    const academicTitle = hideAcademicText(plainName);
    const academicDescription = hideAcademicText(rawDescription);
    let title = plainName.slice(0, 86).trim();
    if (academicTitle) {
      const remainder = plainName.replace(courseCode, '')
        .replace(/^\s*(?:project|group|team)\s*\d*\s*/i, '').trim();
      const generic = /\b(?:group|team|final|assignment|prob\s+stat|probability\s+and\s+statistics)\b/i;
      title = remainder.length > 5 && !hideAcademicText(remainder) && !generic.test(remainder)
        ? remainder.slice(0, 86).trim()
        : 'Public project';
    }

    const description = usePublicDescription(rawDescription) ? rawDescription.slice(0, 225).trim() : '';
    const language = cleanText(repo.language).slice(0, 25);
    const apiName = safeGitHubName.test(rawName) && !/^\.{1,2}$/.test(rawName) ? rawName : '';
    const url = !academicTitle && !academicDescription && apiName
      ? `${githubOrigin}/${owner}/${encodeURIComponent(rawName)}`
      : '';

    return {
      id: `repo-${repo.id}`,
      title: title || 'Public project',
      description,
      language,
      apiName,
      url,
      created,
      month: repo.created_at.slice(0, 7),
      date: displayDate(created),
      fork: repo.fork === true,
      archived: repo.archived === true,
      portfolio: rawName.toLowerCase() === 'portfolio-demo',
    };
  }

  async function fetchPublic(signal) {
    const url = new URL(publicReposUrl);
    const projects = new Map();
    for (let page = 1; ; page += 1) {
      url.searchParams.set('page', String(page));
      const response = await fetch(url, {
        cache: 'no-store',
        credentials: 'omit',
        redirect: 'error',
        signal,
      });
      if (!response.ok) throw new Error('Public inventory unavailable');
      const rows = await response.json();
      if (!Array.isArray(rows) || rows.length > 100) throw new Error('Unexpected repository list');
      for (const row of rows) {
        const project = repoProject(row);
        if (project) projects.set(project.id, project);
      }
      if (rows.length < 100) break;
    }
    return [...projects.values()].sort((a, b) => b.created - a.created || a.title.localeCompare(b.title));
  }

  async function fetchCounts(signal) {
    try {
      const response = await fetch(countsUrl, { cache: 'no-store', credentials: 'omit', redirect: 'error', signal });
      if (!response.ok) return null;
      const payload = await response.json();
      const capturedAt = Date.parse(payload?.capturedAt);
      if (payload?.version !== 1 || !timestamp.test(payload.capturedAt) || !Number.isFinite(capturedAt)) return null;
      if (!payload.buckets || typeof payload.buckets !== 'object' || Array.isArray(payload.buckets)) return null;
      const entries = Object.entries(payload.buckets);
      if (entries.some(([month, count]) => !/^\d{4}-(?:0[1-9]|1[0-2])$/.test(month)
        || !Number.isSafeInteger(count) || count < 0 || count > 100000)) return null;
      return { capturedAt, buckets: Object.fromEntries(entries) };
    } catch {
      return null;
    }
  }

  function closeProgress() {
    if (!activeProgress) return;
    activeProgress.controller.abort();
    activeProgress.button.setAttribute('aria-expanded', 'false');
    activeProgress.panel.hidden = true;
    activeProgress.panel.replaceChildren();
    activeProgress = null;
  }

  function openProgress(record) {
    if (activeProgress?.project.id === record.project.id) return;
    closeProgress();
    expandedProjectId = record.project.id;
    record.button.setAttribute('aria-expanded', 'true');
    record.panel.hidden = false;
    const controller = new AbortController();
    activeProgress = { ...record, controller };
    const dataSource = window.portfolioProgress;
    if (!dataSource) {
      record.panel.append(textElement('p', 'Project progress is temporarily unavailable.', 'progress-status'));
      return;
    }
    dataSource.render(record.panel, record.project, controller.signal).then((visible) => {
      if (visible === false && !controller.signal.aborted) {
        expandedProjectId = null;
        update();
      }
    }).catch(() => {
      if (!controller.signal.aborted) {
        record.panel.replaceChildren(textElement('p', 'Project progress is temporarily unavailable.', 'progress-status'));
      }
    });
  }

  function openLinkedProject(hash) {
    if (!/^#repo-\d+$/.test(hash)) return;
    const record = projectRows.get(hash.slice(1));
    if (record) openProgress(record);
  }

  function publicRow(project) {
    const row = textElement('li', '', 'timeline-entry');
    row.id = project.id;
    row.tabIndex = -1;
    const date = textElement('time', project.date.label, 'timeline-date');
    date.dateTime = project.date.iso;
    const content = textElement('div', '', 'timeline-project');
    const heading = textElement('h4');
    const button = textElement('button', '', 'project-progress-toggle');
    button.type = 'button';
    button.id = `project-toggle-${project.id}`;
    button.setAttribute('aria-expanded', 'false');
    button.setAttribute('aria-controls', `progress-${project.id}`);
    button.textContent = project.title;
    heading.append(button);
    content.append(heading);
    if (project.description) content.append(textElement('p', project.description));

    const labels = [project.language, project.fork && 'Fork', project.archived && 'Archived'].filter(Boolean);
    if (labels.length) {
      const tags = textElement('ul', '', 'timeline-tags');
      tags.setAttribute('role', 'list');
      tags.setAttribute('aria-label', 'Project details');
      for (const label of labels) tags.append(textElement('li', label));
      content.append(tags);
    }
    row.append(date, content);

    if (project.url) {
      const links = textElement('div', '', 'timeline-links');
      const link = textElement('a', 'Repository');
      link.href = project.url;
      link.setAttribute('aria-label', `${project.title} repository`);
      links.append(link);
      row.append(links);
    }
    const panel = textElement('section', '', 'project-progress');
    panel.id = `progress-${project.id}`;
    panel.setAttribute('aria-labelledby', button.id);
    panel.hidden = true;
    row.append(panel);
    const record = { project, button, panel };
    projectRows.set(project.id, record);
    button.addEventListener('click', () => {
      if (activeProgress?.project.id === project.id) {
        expandedProjectId = null;
        closeProgress();
      } else {
        openProgress(record);
      }
    });
    return row;
  }

  function privateRow(count) {
    const row = textElement('li', '', 'timeline-private');
    const group = textElement('ul', '', 'timeline-mysteries');
    group.setAttribute('role', 'list');
    group.setAttribute('aria-label', 'Private projects');
    for (let index = 0; index < count; index += 1) {
      const entry = textElement('li');
      const question = textElement('span', '?');
      question.setAttribute('aria-hidden', 'true');
      entry.append(question, textElement('span', 'Private project', 'timeline-sr-only'));
      group.append(entry);
    }
    row.append(group);
    return row;
  }

  function renderTimeline(projects, snapshot) {
    if (!mounts.timeline) return;
    const rows = projects.map((project) => ({ project, date: project.created, year: project.date.year }));
    if (snapshot) {
      for (const [month, count] of privateProjectCount(snapshot, projects)) {
        if (!count) continue;
        const date = Date.parse(`${month}-01T00:00:00Z`);
        rows.push({ count, date, year: month.slice(0, 4) });
      }
    }
    rows.sort((a, b) => b.date - a.date);
    const content = document.createDocumentFragment();
    let year;
    let list;
    for (const entry of rows) {
      if (entry.year !== year) {
        year = entry.year;
        const group = textElement('div', '', 'timeline-year');
        const heading = textElement('h3', year);
        heading.id = `project-year-${year}`;
        list = textElement('ol', '', 'timeline-list');
        list.setAttribute('role', 'list');
        list.setAttribute('aria-labelledby', heading.id);
        group.append(heading, list);
        content.append(group);
      }
      list.append(entry.project ? publicRow(entry.project) : privateRow(entry.count));
    }
    mounts.timeline.replaceChildren(content);

    if (!checkedInitialAnchor) {
      checkedInitialAnchor = true;
      if (/^#repo-\d+$/.test(location.hash)) {
        openLinkedProject(location.hash);
        document.getElementById(location.hash.slice(1))?.scrollIntoView();
      }
    }
    if (expandedProjectId) {
      const record = projectRows.get(expandedProjectId);
      if (record) openProgress(record);
      else expandedProjectId = null;
    }
  }

  function featuredProjects(projects) {
    const eligible = projects.filter((project) => project.title !== 'Public project' && !project.portfolio);
    return (eligible.length ? eligible : projects).slice(0, 3);
  }

  function renderFeatured(projects) {
    if (mounts.profile) {
      const rows = projects.map((project) => {
        const row = textElement('li');
        const link = textElement('a', project.title);
        link.href = `./#${project.id}`;
        row.append(link);
        if (project.description) row.append(textElement('p', project.description));
        return row;
      });
      mounts.profile.replaceChildren(...rows);
    }
    if (!mounts.map) return;

    const pins = projects.map((project) => {
      const pin = textElement('a', '', 'map-pin');
      pin.href = `#${project.id}`;
      pin.setAttribute('aria-label', project.title);
      pin.dataset.mapNode = project.id;
      pin.dataset.title = project.title;
      pin.dataset.summary = project.description || 'See this project on the timeline.';
      const dot = textElement('span', '', 'pin-dot');
      dot.setAttribute('aria-hidden', 'true');
      const shortName = project.title.length > 19 ? `${project.title.slice(0, 17).trimEnd()}…` : project.title;
      pin.append(dot, textElement('span', shortName, 'pin-label'));
      return pin;
    });
    mounts.map.replaceChildren(...pins);

    const [first] = projects;
    if (mounts.mapTitle) mounts.mapTitle.textContent = first?.title || 'Project highlights';
    if (mounts.mapSummary) {
      mounts.mapSummary.textContent = first
        ? first.description || 'See this project on the timeline.'
        : 'Public projects will appear when GitHub responds.';
    }
    if (mounts.mapLink) {
      mounts.mapLink.href = first ? `#${first.id}` : '#projects';
      mounts.mapLink.textContent = first ? 'View project' : 'View timeline';
    }
    document.dispatchEvent(new Event('portfolio:projects-ready'));
  }

  function setStatus(element, message, retry = false) {
    if (!element) return;
    element.hidden = !message;
    element.textContent = message;
    if (!retry) return;
    const button = textElement('button', 'Retry', 'button button-secondary timeline-retry');
    button.type = 'button';
    button.addEventListener('click', update);
    element.append(' ', button);
  }

  function clearProjects() {
    closeProgress();
    projectRows.clear();
    mounts.timeline?.replaceChildren();
    if (mounts.count) mounts.count.textContent = '';
    renderFeatured([]);
  }

  async function loadProjects() {
    requestedAt = Date.now();
    clearProjects();
    setStatus(mounts.status, 'Checking GitHub for current projects…');
    setStatus(mounts.profileStatus, 'Checking GitHub for current projects…');
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 15000);

    try {
      const [projects, snapshot] = await Promise.all([
        fetchPublic(controller.signal),
        mounts.timeline ? fetchCounts(controller.signal) : null,
      ]);
      renderTimeline(projects, snapshot);
      renderFeatured(featuredProjects(projects));
      if (mounts.count) mounts.count.textContent = `${projects.length} public project${projects.length === 1 ? '' : 's'}`;
      let status = '';
      if (!snapshot) status = 'Private project markers are temporarily unavailable.';
      else if (!projects.length && !Object.keys(snapshot.buckets).length) status = 'No projects to display yet.';
      setStatus(mounts.status, status);
      setStatus(mounts.profileStatus, projects.length ? '' : 'No public projects to display yet.');
    } catch {
      clearProjects();
      setStatus(mounts.status, 'The live project list is temporarily unavailable.', true);
      setStatus(mounts.profileStatus, 'Public projects are temporarily unavailable.', true);
    } finally {
      clearTimeout(timeout);
    }
  }

  function update() {
    if (!inFlight) {
      inFlight = loadProjects().finally(() => {
        inFlight = null;
      });
    }
    return inFlight;
  }

  window.addEventListener('hashchange', () => openLinkedProject(location.hash));
  mounts.mapLink?.addEventListener('click', () => openLinkedProject(mounts.mapLink.hash));
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') update();
  });
  window.addEventListener('pageshow', (event) => {
    if (event.persisted) update();
  });
  window.addEventListener('focus', () => {
    if (!document.hidden && Date.now() - requestedAt >= 15000) update();
  });
  setInterval(() => {
    if (!document.hidden) update();
  }, refreshInterval);

  update();
})();
