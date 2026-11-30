import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { createServer } from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const scriptDirectory = path.dirname(fileURLToPath(import.meta.url));
const defaultRoot = path.resolve(scriptDirectory, '..');

export function readExcludes(root) {
  const lines = readFileSync(path.join(root, '_config.yml'), 'utf8').split(/\r?\n/);
  const excludeLine = lines.findIndex((line) => line.trim() === 'exclude:');
  const excludes = [];

  if (excludeLine !== -1) {
    for (const line of lines.slice(excludeLine + 1)) {
      if (/^\s*$/.test(line) || /^\s*#/.test(line)) continue;
      if (!/^\s/.test(line)) break;

      const match = line.match(/^\s+-\s+(\S+)\s*$/);
      if (match) excludes.push(match[1]);
    }
  }

  if (excludes.length === 0) {
    throw new Error('The Jekyll exclude list is empty');
  }

  for (const entry of excludes) {
    if (/[*?\["']/.test(entry)) {
      throw new Error(`Invalid Jekyll exclude entry: ${entry}`);
    }
  }

  return excludes;
}

export function trackedFiles(root) {
  const output = execFileSync('git', ['-C', root, 'ls-files', '-z']);
  return output
    .toString('utf8')
    .split('\0')
    .filter(Boolean)
    .map((file) => file.replaceAll('\\', '/'));
}

export function isPublished(relPath, excludes) {
  const normalized = relPath.replaceAll('\\', '/');
  const hiddenFromJekyll = normalized
    .split('/')
    .some((segment) => /^[._#]/.test(segment) || segment.endsWith('~'));

  if (hiddenFromJekyll) return false;
  if (excludes.some((entry) => normalized === entry || normalized.startsWith(entry))) {
    return false;
  }
  return true;
}

export function publishedFiles(root) {
  const excludes = readExcludes(root);
  return trackedFiles(root).filter((file) => isPublished(file, excludes)).sort();
}

const contentTypes = new Map([
  ['.html', 'text/html'],
  ['.js', 'text/javascript'],
  ['.mjs', 'text/javascript'],
  ['.css', 'text/css'],
  ['.json', 'application/json'],
  ['.svg', 'image/svg+xml'],
  ['.png', 'image/png'],
  ['.jpg', 'image/jpeg'],
  ['.jpeg', 'image/jpeg'],
  ['.xml', 'application/xml'],
  ['.txt', 'text/plain'],
]);

function notPublished(response) {
  response.writeHead(404, {
    'Cache-Control': 'no-store',
    'Content-Type': 'text/plain',
  });
  response.end('404 not published');
}

function serve(port, root) {
  const published = new Set(publishedFiles(root));
  const server = createServer((request, response) => {
    let relPath;
    try {
      const requestPath = (request.url ?? '/').split('?', 1)[0];
      relPath = decodeURIComponent(requestPath);
    } catch {
      notPublished(response);
      return;
    }

    if (relPath.startsWith('/')) relPath = relPath.slice(1);
    if (relPath.includes('..')) {
      notPublished(response);
      return;
    }

    if (relPath === '' || relPath.endsWith('/')) relPath += 'index.html';

    if (!published.has(relPath) && published.has(`${relPath}/index.html`)) {
      response.writeHead(301, {
        'Cache-Control': 'no-store',
        Location: `/${relPath}/`,
      });
      response.end();
      return;
    }

    if (!published.has(relPath)) {
      notPublished(response);
      return;
    }

    const contentType = contentTypes.get(path.extname(relPath).toLowerCase())
      ?? 'application/octet-stream';
    response.writeHead(200, {
      'Cache-Control': 'no-store',
      'Content-Type': contentType,
    });
    response.end(readFileSync(path.join(root, ...relPath.split('/'))));
  });

  server.listen(port, '127.0.0.1', () => {
    console.log(`Serving published site on http://127.0.0.1:${port}/`);
  });
}

if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  const [command, firstArgument, secondArgument] = process.argv.slice(2);

  if (command === 'list') {
    const root = path.resolve(firstArgument ?? defaultRoot);
    console.log(publishedFiles(root).join('\n'));
  } else if (command === 'serve') {
    const port = Number(firstArgument ?? 8765);
    const root = path.resolve(secondArgument ?? defaultRoot);
    serve(port, root);
  } else {
    console.error('Usage: node scripts/published-files.mjs <list [root] | serve [port] [root]>');
    process.exitCode = 1;
  }
}
