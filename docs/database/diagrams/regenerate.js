/**
 * Strip attribute comments from mermaid erDiagram .mmd files.
 * Removes "..." portions that v11 parser chokes on.
 * Replaces PK_FK with PK FK (mermaid v11 doesn't accept combined marker).
 */
const fs = require('fs');
const path = require('path');

const files = ['conceptual.mmd', 'logical.mmd'];
const dir = path.resolve(__dirname, 'sources');

for (const f of files) {
  const p = path.join(dir, f);
  let s = fs.readFileSync(p, 'utf8');

  // Mermaid v11 doesn't accept combined PK FK markers — use just FK.
  s = s.replace(/PK_FK\b/g, 'FK');
  s = s.replace(/\s+PK\s+FK\b/g, ' FK');
  s = s.replace(/\bFK\s+FK\b/g, 'FK');

  // Strip "..." comments from attribute lines only.
  s = s.replace(/^(\s+\S+\s+\S+)\s+"[^"]*"(.*)$/gm, '$1$2');

  // Remove pseudo-attribute lines.
  s = s.replace(/^\s+text __index__.*$/gm, '');
  s = s.replace(/^\s+text __unique__.*$/gm, '');
  s = s.replace(/^\s+text __primary_key__.*$/gm, '');

  fs.writeFileSync(p, s);
  console.log(`✓ Cleaned ${f}`);
}