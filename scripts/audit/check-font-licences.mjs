import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';

const pins = {
  'apps/web/public/fonts/LICENCES.md':
    '216f3cc96ffdbd8ddaab4ad3a2d1bec35b7617d43790c91997e1b597528bba9a',
  'apps/web/public/fonts/dmsans/OFL.txt':
    '9af36190332437f5ecd09974de43c1f7c77a310a996cdd8ceb25628b458840e1',
  'apps/web/public/fonts/firacode/OFL.txt':
    '926041dac670e6922505e35ac1661a4e8d20f1ffeabbbcb5edb5544370702369',
  'apps/web/public/fonts/ibmplexmono/OFL.txt':
    '7e6b2818edbd8f6a01ae80641cc8f16a51080d08fb4e532be3a0b6f74adb07da',
  'apps/web/public/fonts/inter/OFL.txt':
    '5b9321a4298cfeb6b34354164a1c3afc3db114569984c502b9b35d988fd58c57',
  'apps/web/public/fonts/jetbrainsmono/OFL.txt':
    'b2fe5e8987594e9ffd1d2ca52a2f5d73eb8335243893c5d6254b5ad69269591d',
  'apps/web/public/fonts/plusjakartasans/OFL.txt':
    '995c7199cab65954f545996326755daee7b63cc6b42b06c13da1f9502ab08a99',
  'apps/web/public/fonts/poppins/OFL.txt':
    '6be04893d770899a015649c7aa3b582f871b272f8747a92b78b17c3e5c8b2573',
  'apps/web/public/fonts/syne/OFL.txt':
    'cc43cdce6f91c57989af8459341c276655e34224e954fa69c2ad700831a742d8',
};

let failed = false;
for (const [path, expected] of Object.entries(pins)) {
  let actual = null;
  try {
    actual = createHash('sha256').update(readFileSync(path)).digest('hex');
  } catch {
    actual = null;
  }
  if (actual !== expected) {
    console.error(`Licence material changed: ${path}.`);
    console.error(
      'A licence file changed - read the new terms and confirm before updating this hash.',
    );
    failed = true;
  }
}

if (failed) process.exit(1);
console.log('font licence pins: 9/9');
