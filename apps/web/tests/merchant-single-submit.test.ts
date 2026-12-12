import {readFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {expect,it} from 'vitest';
it('uses one order submission and waits for confirmation before navigation',()=>{
 const source=readFileSync(resolve(process.cwd(),'components/wasl/portal (1).jsx'),'utf8');
 const begin=source.indexOf('Be = async () => {');
 const end=source.indexOf('\n\t\treturn (0, d.jsxs)',begin);
 expect(begin).toBeGreaterThan(0);expect(end).toBeGreaterThan(begin);
 const handler=source.slice(begin,end);
 expect(handler).toContain('await n(');
 expect(handler).not.toContain('apiFetch("/api/wasl/orders"');
 expect(handler).toContain('requestLock.current');
 expect(handler).toContain('if (result === null)');
});
