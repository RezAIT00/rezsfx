# Search Rez SFX offline

Start with the source and action. Add a material or setting to narrow the search. Use a filter when a property must be exact.

```sh
rezsfx search "quiet footsteps on gravel" --category footsteps --max-ms 1000
rezsfx search "light rain on glass" --license CC0-1.0
rezsfx search "inventory hover" --limit 5 --json
rezsfx search "spaceship thruster" --loop
rezsfx search --pack rez-lockbox --offset 12 --limit 12
```

Use `rezsfx stats` to see installed pack IDs and categories. The same search is available through the MCP tool `search_sounds`.

## Reading results

Each JSON response contains `total` for the full filtered search and `results` for the requested page. Each result retains its source metadata. Two additional fields explain the ranking.

- `score` is useful for ordering a single search. Its scale depends on the query and installed catalog.
- `matched` lists normalized query concepts supported by the record, including related terms. A window recording can match `glass`. Inspect the title, tags and original filename to see the actual description.

Use `--category`, `--pack` and `--license` with exact, case-sensitive values. Both duration bounds are inclusive. `--loop` and `--no-loop` each exclude recordings with unknown loop status. A non-looping recording can contain many events. Search for `"one shot"` to find a one-shot label.

The default page contains up to 12 sounds. Set `--offset` to the number already viewed. With no query, search browses in catalog order and scores are zero. An unmatched query returns an empty page with a total of zero.

## Choosing better terms

| Request | What to expect |
| --- | --- |
| `footsteps on gravel` | Steps on gravel and related surfaces such as pebbles. A pile of falling gravel alone is insufficient. |
| `metallic impact` | A metal hit ranks ahead of a related sound such as a steel clang. |
| `monster growl` | A growling monster or a related creature vocalization such as a goblin snarl. |
| `laser rifle` | Direct descriptions rank above alternatives such as a plasma blaster. |
| `inventory hover` | Inventory mouse-over cues and related menu highlights. |

Text search uses English metadata. Acoustic similarity is a separate search. Missing or overly broad tags can cause missed matches or false positives. Qualities such as *quiet*, *heavy* and *short* influence ranking when present in the description. Use duration filters for timing. Audition the recording before relying on its loudness, material or loop quality.

Search does not interpret negation, Boolean operators or arbitrary scene instructions. Try separate searches for separate layers. If a detailed request returns nothing, remove a constraint or try a different source word. For instance, try `rain` after `rain on glass` if the surface is negotiable.

## Find variations by sound

```sh
rezsfx similar orbit-deck-1 --limit 4
rezsfx similar orbit-airlock-open --across --license CC0-1.0 --limit 8
rezsfx info orbit-deck-1
```

Similarity uses 20 measured frequency bands plus duration, onset-to-peak time, the peak-to-RMS difference and words shared by the labels. By default it stays in the same category. Use `--across` to find other materials with a similar sound. The 0?100 score ranks candidates and is not a probability. Check the recording, especially when using a long ambience as a reference. The spectrum summarizes a whole clip.

The [prompt suite](../test/prompts.test.mjs) checks for a relevant category and action among the first three results of 121 example requests. It measures retrieval on known examples. A result can still sound wrong for the scene.

## Implementation and regression checks

In the repository, `createSearch(sounds)` builds an in-memory index once. Call the returned synchronous function repeatedly with validated options. Rebuild it when the catalog changes.

```js
import { createSearch } from './src/search.mjs';

const search = createSearch(sounds);
const page = search({
  query: 'footsteps on gravel', category: 'footsteps',
  license: 'CC0-1.0', minMs: 100, maxMs: 1000,
  loop: false, limit: 5, offset: 0
});
```

The index splits camel case, punctuation and numbers, folds accents, and recognizes common phrases and inflections. It indexes titles, tags, categories and known loop status. Original names are useful for known-file lookup. Exact IDs and original base filenames get a ranking boost. A filter still applies to an exact match.

The search starts with the most selective required concept. A record must support each required concept directly or through one related term. Exact terms, title phrases, relevant categories and more distinctive words score higher. A bounded penalty spreads similar takes across the results before pagination. Ties use the sound ID.

Run `node --test test/search.test.mjs` to exercise the synthetic fixtures independently of installed packs. When extending [the vocabulary](../src/taxonomy.mjs), use equivalent forms for interchangeable spellings and one-way related terms for broader suggestions. Include a near miss in [the tests](../test/search.test.mjs) to guard against unrelated results.
