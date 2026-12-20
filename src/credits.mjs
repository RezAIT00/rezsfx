// A standalone function used in the CLI, MCP server and browser.
export function creditsFor(sounds) {
  const lines = ['Sound credits', ''];
  for (const item of sounds) {
    const sound = item.source || item;
    const label = item.file || sound.id + '.' + sound.format;
    lines.push(label + ' — ' + sound.title, sound.creator, sound.url);
    if (sound.license === 'CC-BY-4.0') {
      if (sound.dataset) lines.push(sound.dataset);
      lines.push('CC BY 4.0  https://creativecommons.org/licenses/by/4.0/');
      if (sound.changes) lines.push(sound.changes);
      if (item.sha256 !== sound.sha256) lines.push('Decoded to PCM WAV for export.');
    } else if (sound.license === 'CC0-1.0') {
      lines.push('CC0 1.0  https://creativecommons.org/publicdomain/zero/1.0/');
      if (sound.dataset) lines.push(sound.dataset, 'Collection license  https://creativecommons.org/licenses/by/4.0/');
      if (sound.changes) lines.push(sound.changes);
      if (item.sha256 !== sound.sha256) lines.push('Decoded to PCM WAV for export.');
    } else {
      lines.push('Public domain. See the linked source for details.');
    }
    lines.push('');
  }
  return lines.join('\n');
}
