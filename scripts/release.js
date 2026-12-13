'use strict';

const { execFileSync } = require('node:child_process');
const fs = require('node:fs');

function notes(markdown, tag) {
  if (!/^v\d+\.\d+\.\d+$/.test(tag)) throw Error('版本标签无效：' + tag);
  const sections = markdown.split(/^## /m).slice(1);
  const matches = sections.filter((part) => part.startsWith('[' + tag.slice(1) + '] '));
  if (matches.length !== 1) throw Error('找不到唯一的版本说明：' + tag);
  const body = matches[0].split('\n').slice(1).join('\n').trim();
  if (!body.replace(/^#+ .*$/gm, '').trim()) throw Error('版本说明为空：' + tag);
  return body;
}

if (require.main === module) {
  const [action, ...tags] = process.argv.slice(2);
  if (!['preview', 'publish'].includes(action) || !tags.length) throw Error('请指定 preview 或 publish 和版本标签');
  const markdown = fs.readFileSync('CHANGELOG.md', 'utf8');
  const releases = tags.map((tag) => ({ tag, body: notes(markdown, tag) }));
  const gh = (...args) => execFileSync('gh', args, { encoding: 'utf8' }).trim();
  const entries = JSON.parse(gh('api', '--paginate', '--slurp', 'repos/{owner}/{repo}/releases?per_page=100')).flat();
  const existing = new Set(entries.map((r) => r.tag_name));
  const versions = entries
    .filter((r) => !r.draft && !r.prerelease)
    .map((r) => r.tag_name)
    .filter((t) => /^v\d+\.\d+\.\d+$/.test(t));
  for (const { tag, body } of releases) {
    if (existing.has(tag)) continue;
    const latest =
      versions
        .concat(tags)
        .sort((a, b) => a.localeCompare(b, 'en', { numeric: true }))
        .at(-1) === tag;
    if (action === 'preview') console.log(tag, latest, body.length, body.split('\n')[0]);
    else {
      console.log(
        gh(
          'release',
          'create',
          tag,
          '--verify-tag',
          '--title',
          '成迹 ' + tag.slice(1),
          '--notes',
          body,
          '--latest=' + latest
        )
      );
      existing.add(tag);
    }
  }
}

module.exports = notes;
