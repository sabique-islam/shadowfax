'use strict';

function parseLocator(raw) {
  const original = String(raw || '').trim();
  if (!original) return null;
  const schemeAt = original.indexOf('://');
  let rest = schemeAt >= 0 ? original.slice(schemeAt + 3) : original;
  if (rest.startsWith('//')) rest = rest.slice(2);
  const hash = rest.indexOf('#');
  if (hash >= 0) rest = rest.slice(0, hash);
  const slash = rest.indexOf('/');
  const hostPort = (slash >= 0 ? rest.slice(0, slash) : rest).toLowerCase();
  const pathAndQuery = slash >= 0 ? rest.slice(slash) : '/';
  const queryAt = pathAndQuery.indexOf('?');
  const path = queryAt >= 0 ? pathAndQuery.slice(0, queryAt) : pathAndQuery;
  const host = hostPort.replace(/:\d+$/, '');
  if (!host || host.indexOf('.') === -1 || /\s/.test(host)) return null;
  const cleanPath = path || '/';
  return {
    host,
    path: cleanPath,
    key: host + (cleanPath === '/' ? '/' : cleanPath.replace(/\/+$/, '')),
  };
}

function hostMatches(host, domain) {
  const h = String(host || '').toLowerCase();
  const d = String(domain || '').toLowerCase();
  if (!h || !d) return false;
  return h === d || h.endsWith('.' + d);
}

module.exports = { parseLocator, hostMatches };
