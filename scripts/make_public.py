#!/usr/bin/env python3
"""Probe + désactive la protection du projet folia."""
import json, os, urllib.request

token = None
for p in ('~/Library/Application Support/com.vercel.cli/auth.json', '~/.vercel/auth.json'):
    fp = os.path.expanduser(p)
    if os.path.exists(fp):
        token = json.load(open(fp)).get('token'); break

def api(path, data=None, method=None):
    req = urllib.request.Request('https://api.vercel.com'+path,
        data=json.dumps(data).encode() if data else None,
        headers={'Authorization': f'Bearer {token}', 'Content-Type': 'application/json'},
        method=method or ('PATCH' if data else 'GET'))
    try:
        return json.load(urllib.request.urlopen(req, timeout=30))
    except urllib.error.HTTPError as e:
        return {'_error': e.code, '_body': e.read().decode()[:400]}

# 1. équipe (le projet vit dans theodorebeaupre-progs-projects)
teams = api('/v2/teams')
team_id = None
for t in teams.get('teams', []):
    if 'theodorebeaupre' in t.get('slug',''):
        team_id = t['id']; print('team:', t['slug']); break

# 2. settings actuels du projet
q = f'?teamId={team_id}' if team_id else ''
proj = api(f'/v9/projects/folia{q}')
if '_error' in proj:
    print('project fetch:', proj); raise SystemExit(1)
for k in ('ssoProtection','passwordProtection','deploymentExpiration'):
    if k in proj: print(k, '=', json.dumps(proj[k])[:120])

# 3. désactive la protection SSO
patch = api(f'/v9/projects/folia{q}', {'ssoProtection': None}, 'PATCH')
if '_error' in patch:
    print('patch ssoProtection:', patch['_error'], patch['_body'][:300])
else:
    print('OK ssoProtection ->', json.dumps(patch.get('ssoProtection')))
