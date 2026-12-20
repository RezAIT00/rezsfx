import { writeFile } from 'node:fs/promises';
import { openLibrary } from '../src/library.mjs';
import { releaseBase } from '../src/distribution.mjs';

const {kits} = await (await openLibrary()).kits();
const lines = [
  '# Download WAV kits',
  '',
  'Pick a kit and extract its ZIP into your project. Each folder contains CC0 WAVs, an event map, source records and credits. No account or installer is required.',
  '',
  'Open the [live sound browser](https://rezait00.github.io/rezsfx/) and choose **Kits** to audition individual sounds. The [offline library]('+releaseBase+'rezsfx-library.zip) includes all folders in `kits/`. Use [the playback guide](USAGE.md) to integrate a kit or [connect an agent](MCP.md).',
  '',
  '| Download | WAVs | Event names |',
  '| --- | ---: | --- |',
  ...kits.map(k=>'| ['+k.title+']('+releaseBase+'rezsfx-kit-'+k.id+'.zip) · `'+k.id+'` | '+k.sounds+' | '+k.events.map(name=>'`'+name+'`').join(', ')+' |'),
  '',
  'To use the CLI instead, run `rezsfx kit` followed by the kit ID. For example, `rezsfx kit trail` creates `sounds/trail/` with all '+kits.find(k=>k.id==='trail').sounds+' takes.',
  ''
];
await writeFile(new URL('../docs/KITS.md',import.meta.url),lines.join('\n'));
