"""Publish monthly counts from repository metadata without retaining repository details."""

import argparse
from collections import Counter
from datetime import datetime, timezone
import json
import os
from pathlib import Path
import sys
from tempfile import NamedTemporaryFile
from urllib.error import HTTPError, URLError
from urllib.parse import urlencode
from urllib.request import build_opener, HTTPRedirectHandler, Request


OWNER = 'wakeupat4ann'
API_ORIGIN = 'https://api.github.com'
PAGE_SIZE = 100


class SnapshotError(Exception):
    """An error whose message contains no data returned by GitHub."""


class RejectRedirects(HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        return None


def get_json(path, token=None):
    headers = {
        'Accept': 'application/vnd.github+json',
        'X-GitHub-Api-Version': '2026-03-10',
        'User-Agent': 'portfolio-timeline-snapshot',
    }
    if token:
        headers['Authorization'] = f'Bearer {token}'
    request = Request(f'{API_ORIGIN}{path}', headers=headers)

    try:
        with build_opener(RejectRedirects).open(request, timeout=20) as response:
            return json.load(response)
    except HTTPError as error:
        raise SnapshotError(f'GitHub API returned HTTP {error.code}.') from None
    except (URLError, OSError, ValueError):
        raise SnapshotError('GitHub API could not provide a valid response.') from None


def repository_pages(path, filters, token=None):
    page = 1
    while True:
        query = urlencode({**filters, 'per_page': PAGE_SIZE, 'page': page})
        records = get_json(f'{path}?{query}', token)
        if not isinstance(records, list) or len(records) > PAGE_SIZE:
            raise SnapshotError('GitHub returned an invalid repository page.')
        yield from records
        if len(records) < PAGE_SIZE:
            return
        page += 1


def inventory(path, filters, token=None):
    owned = {}
    for item in repository_pages(path, filters, token):
        if not isinstance(item, dict) or not isinstance(item.get('owner'), dict):
            raise SnapshotError('GitHub returned invalid repository ownership data.')
        login = item['owner'].get('login')
        if not isinstance(login, str):
            raise SnapshotError('GitHub returned invalid repository ownership data.')
        if login.casefold() != OWNER:
            continue

        repository_id = item.get('id')
        private = item.get('private')
        raw_date = item.get('created_at')
        if type(repository_id) is not int or repository_id <= 0 or repository_id in owned:
            raise SnapshotError('GitHub returned an invalid or duplicate repository ID.')
        if type(private) is not bool or not isinstance(raw_date, str):
            raise SnapshotError('GitHub returned invalid repository visibility or dates.')
        try:
            created = datetime.fromisoformat(raw_date.replace('Z', '+00:00'))
            if created.tzinfo is None:
                raise ValueError
            month = created.astimezone(timezone.utc).strftime('%Y-%m')
        except ValueError:
            raise SnapshotError('GitHub returned an invalid creation date.') from None

        # Retain only the fields needed to validate completeness and compute counts.
        owned[repository_id] = (private, month)
    return owned


def build_snapshot(token):
    account = get_json('/user', token)
    login = account.get('login') if isinstance(account, dict) else None
    if not isinstance(login, str) or login.casefold() != OWNER:
        raise SnapshotError('The metadata token must belong to the portfolio owner.')

    sort_options = {'sort': 'created', 'direction': 'desc'}
    authenticated = inventory('/user/repos', {**sort_options, 'affiliation': 'owner', 'visibility': 'all'}, token)
    verified_public = inventory(f'/users/{OWNER}/repos', {**sort_options, 'type': 'owner'})
    authenticated_public = {key: value for key, value in authenticated.items() if not value[0]}
    if not verified_public or authenticated_public != verified_public:
        raise SnapshotError('The public inventory changed or could not be fully verified. Retry the sync.')

    expected_private = account.get('owned_private_repos')
    if type(expected_private) is int and sum(private for private, _ in authenticated.values()) != expected_private:
        raise SnapshotError('The token does not report all owned private repositories.')

    buckets = Counter(month for _, month in authenticated.values())
    captured_at = datetime.now(timezone.utc).isoformat(timespec='seconds').replace('+00:00', 'Z')
    return {'version': 1, 'capturedAt': captured_at, 'buckets': dict(sorted(buckets.items()))}


def write_snapshot(path, snapshot):
    with NamedTemporaryFile(mode='w', encoding='utf-8', dir=path.parent, delete=False) as temporary:
        temporary_path = Path(temporary.name)
        try:
            json.dump(snapshot, temporary, indent=2)
            temporary.write('\n')
            temporary.close()
            temporary_path.replace(path)
        finally:
            temporary_path.unlink(missing_ok=True)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--output', type=Path, required=True)
    args = parser.parse_args()
    token = os.environ.get('PORTFOLIO_METADATA_TOKEN', '').strip()
    if not token:
        sys.exit('PORTFOLIO_METADATA_TOKEN is missing.')

    try:
        snapshot = build_snapshot(token)
        write_snapshot(args.output, snapshot)
    except SnapshotError as error:
        sys.exit(str(error))
    except OSError:
        sys.exit('Could not write the anonymous timeline snapshot.')


if __name__ == '__main__':
    main()
