import { execFileSync, spawn } from 'node:child_process';
import fs from 'node:fs';
import module, { createRequire } from 'node:module';
import path from 'node:path';
import url, { pathToFileURL } from 'node:url';

const require = createRequire(import.meta.url);
const cwd = process.cwd();
const file = path.join(cwd, 'index.ts');
const text = fs.readFileSync(file, 'utf8');
const lines = text.split('\n');
const line = lines.findIndex((l) => l.trim() === 'foo.');
const character = lines[line].length;
const offset = lines.slice(0, line).reduce((sum, l) => sum + l.length + 1, 0) + character;

// --- TypeScript 6 (LanguageService) ---
const ts6 = require('typescript6');
const configFile = ts6.readConfigFile(path.join(cwd, 'tsconfig.json'), ts6.sys.readFile);
const parsed = ts6.parseJsonConfigFileContent(configFile.config, ts6.sys, cwd);
const ls = ts6.createLanguageService(
	{
		getScriptFileNames: () => parsed.fileNames,
		getScriptVersion: () => '1',
		getScriptSnapshot: (f) =>
			fs.existsSync(f)
				? ts6.ScriptSnapshot.fromString(fs.readFileSync(f, 'utf8'))
				: undefined,
		getCurrentDirectory: () => cwd,
		getCompilationSettings: () => parsed.options,
		getDefaultLibFileName: (o) => ts6.getDefaultLibFilePath(o),
		fileExists: ts6.sys.fileExists,
		readFile: ts6.sys.readFile,
		readDirectory: ts6.sys.readDirectory,
		directoryExists: ts6.sys.directoryExists,
		getDirectories: ts6.sys.getDirectories,
	},
	ts6.createDocumentRegistry(),
);

console.log(`=== TypeScript ${ts6.version} (tsjs) ===`);
const ts6Comps = ls.getCompletionsAtPosition(file, offset, {});
for (const entry of ts6Comps?.entries ?? []) {
	const det = ls.getCompletionEntryDetails(
		file,
		offset,
		entry.name,
		{},
		undefined,
		{},
		undefined,
	);
	console.log(`${entry.name} => ${det ? ts6.displayPartsToString(det.displayParts) : ''}`);
}

// --- TypeScript 7 (tsgo --lsp) ---
async function runTsgo(pkgName) {
	const pkgPath = require.resolve(`${pkgName}/package.json`);
	const tsDir = path.dirname(pkgPath);
	const { default: getExePath } = await import(
		pathToFileURL(path.join(tsDir, 'lib/getExePath.js')).href
	);
	const exe = getExePath({ fs, module, path, url });
	const version = execFileSync(exe, ['--version'], { encoding: 'utf8' })
		.trim()
		.replace(/^Version\s+/, '');

	const proc = spawn(exe, ['--lsp', '-stdio'], { cwd });
	const timeout = setTimeout(() => {
		console.error(`Timed out waiting for LSP (${pkgName})`);
		proc.kill();
		process.exit(1);
	}, 10_000);

	let buf = Buffer.alloc(0);
	const pending = new Map();
	let seq = 1;

	const writeMsg = (obj) => {
		const body = JSON.stringify(obj);
		proc.stdin.write(`Content-Length: ${Buffer.byteLength(body)}\r\n\r\n${body}`);
	};
	const send = (method, params) => {
		const id = seq++;
		writeMsg({ jsonrpc: '2.0', id, method, params });
		return new Promise((resolve) => pending.set(id, resolve));
	};

	proc.stdout.on('data', (chunk) => {
		buf = Buffer.concat([buf, chunk]);
		while (true) {
			const idx = buf.indexOf('\r\n\r\n');
			if (idx === -1) break;
			const len = Number(
				buf
					.slice(0, idx)
					.toString()
					.match(/Content-Length: (\d+)/)[1],
			);
			if (buf.length < idx + 4 + len) break;
			const msg = JSON.parse(buf.slice(idx + 4, idx + 4 + len).toString());
			buf = buf.slice(idx + 4 + len);
			if (msg.method && msg.id !== undefined) {
				writeMsg({ jsonrpc: '2.0', id: msg.id, result: null });
			} else if (msg.id !== undefined && pending.has(msg.id)) {
				pending.get(msg.id)(msg);
				pending.delete(msg.id);
			}
		}
	});

	await send('initialize', {
		processId: process.pid,
		rootUri: `file://${cwd}`,
		capabilities: {
			textDocument: {
				completion: {
					completionItem: { resolveSupport: { properties: ['detail', 'documentation'] } },
				},
			},
		},
	});
	writeMsg({ jsonrpc: '2.0', method: 'initialized', params: {} });

	const uri = `file://${file}`;
	writeMsg({
		jsonrpc: '2.0',
		method: 'textDocument/didOpen',
		params: { textDocument: { uri, languageId: 'typescript', version: 1, text } },
	});

	console.log(`\n=== ${pkgName} ${version} (tsgo --lsp) ===`);
	const comp = await send('textDocument/completion', {
		textDocument: { uri },
		position: { line, character },
	});

	for (const item of comp.result?.items ?? []) {
		const resolved = await send('completionItem/resolve', item);
		console.log(`${item.label} => ${resolved.result?.detail}`);
	}

	clearTimeout(timeout);
	proc.kill();
}

await runTsgo('typescript');
await runTsgo('typescript-next');
if (fs.existsSync('typescript-patched/built/local/tsc')) await runTsgo('typescript-patched');
else console.log('\n=== typescript-patched (skipped — run `pnpm run patch:ts` to build) ===');
