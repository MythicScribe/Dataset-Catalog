# Dataset-Catalog

The Dataset catalog: a list of Custom datasets for [MythicScribe](https://github.com/MythicScribe/MythicScribe), hosted by their publishers.

A Custom dataset adds names to MythicScribe: the Mechanics, Enums, Placeholders, Schemas and File types of a plugin it does not know, or of your own server. MythicScribe's "Add Custom Dataset" command offers the entries of [`catalog.json`](catalog.json), and adds the one you pick by its URL. This repo holds only that list: each publisher hosts their own data, under their own license.

## Publishing a Custom dataset

1. **Write it in the Dataset shape**: one JSON file, `{ "shape": 4, "datasets": { ... } }`, or a Bundle that lists several. MythicScribe's wiki, [Custom Datasets](https://github.com/MythicScribe/MythicScribe/wiki/Custom-Datasets), says how. Name the file `*.mythicdatasets.json` (a Bundle `*.mythicbundle.json`), and VS Code checks it as you write. Another shape, and the old format (`{ "version": 2, "data": ... }`, or a Bundle entry with an `elementType` other than `Bundle`), are not accepted.
2. **Host it** at an https URL that serves the file itself, such as `https://raw.githubusercontent.com/<you>/<repo>/main/mypack.mythicdatasets.json`. A Bundle lists https URLs, or paths that start with `.`, relative to the Bundle; not files on your machine.
3. **Add an entry** to `catalog.json` by pull request, at the end of the list, written as the file is (4 spaces; `npm run format` writes it so). If you would rather not open a pull request, fill in the issue form "Suggest an entry", and the maintainer opens it for you.

An entry has these fields; [`catalog.schema.json`](catalog.schema.json) holds the rules:

| Field | |
| --- | --- |
| `id` | `publisher/name`, which no other entry has. It never changes. |
| `name` | The name that MythicScribe lists. |
| `description` | What the data adds, in a sentence or two. |
| `plugins` | The Plugins whose names the data holds. |
| `license` | The license of the data: an [SPDX id](https://spdx.org/licenses/), or `NOASSERTION`. Required; any text is accepted. |
| `homepage` | Optional: where to read about the data, or report a problem with it. |
| `maintainers` | The GitHub logins, without `@`, of those who look after the data. Each must exist. |
| `url` | The https URL of the Custom dataset or Bundle. |

```json
{
    "id": "yourname/mypack",
    "name": "My pack",
    "description": "The Mechanics and Enums of MyPlugin.",
    "plugins": ["MyPlugin"],
    "license": "MIT",
    "homepage": "https://github.com/yourname/mypack",
    "maintainers": ["yourname"],
    "url": "https://raw.githubusercontent.com/yourname/mypack/main/mypack.mythicdatasets.json"
}
```

## What the review looks at

The pull request's checks, whose results are in its job summary:

- `catalog.json` fits its schema, each `id` is its own, and the file is written with 4 spaces.
- Each `maintainers` login of a new or changed entry is a GitHub account.
- Its `url`, and each URL its Bundles list, downloads and fits MythicScribe's schemas for authors (`custom-datasets-v4.schema.json` or `custom-datasets-bundle.schema.json`), and none is in another shape or in the old format.
- The built-in names it replaces: the names of the entry that MythicScribe's own data (the newest Published datasets) has too, in the same section: the name of a mechanic or a placeholder whatever its plugin, and the value of an enum in a Minecraft version that both have it in. A Custom dataset's names win over the built-in ones, so the maintainer reads this list before approving. It also has what the entry adds to the Object types, which can change how a line is read: a type of its own, and the signs and the followers (`followedBy`) that it adds to a built-in one.

The maintainer then reads what the data is for and approves, or asks for changes.

## Entries follow their URL

An entry is reviewed once, when it is added. After that, MythicScribe downloads whatever its URL serves: you change your data without a pull request here, and nobody reviews it again. Only a change to the entry itself (its URL, its maintainers) is a new pull request, and a new review. MythicScribe says so where it lists the catalog.

## Removal

A workflow checks every entry once a day, as the pull request did (without the list of replaced names).

- At an entry's first failure, it opens an issue that mentions the entry's `maintainers`, and only one: the next days' runs find it.
- When the entry passes again, the issue closes by itself, and so does its removal pull request, if one is open. The workflow deletes the removal pull request's branch, open or closed.
- When the entry still fails 14 days after the issue was opened, the workflow opens a pull request that removes it, one per issue. The maintainer merges it, or closes it to keep the entry. Nothing removes an entry without the maintainer.

A maintainer can also ask for their entry to be removed, by issue or by pull request.

## For the maintainer

- **The daily schedule stops** after 60 days without activity in the repo: GitHub turns it off, and emails the maintainer. Turn it back on in Actions > "Daily check" > "Enable workflow".
- **No check is required on `main`.** The removal pull request is opened with the workflow's `GITHUB_TOKEN`, and GitHub starts no workflow for it: a required check would never run.
- **The schemas for authors** come from `json-schemas/` on MythicScribe's `main`. To check with another branch, tag or commit of MythicScribe, set the repository variable `SCHEMAS_REF` (Settings > Secrets and variables > Actions > Variables); both workflows read it. Delete it to go back to `main`.
- **A trial of the removal**: run "Daily check" by hand (Actions > "Daily check" > "Run workflow") with `days` set to 0. A broken entry gets its issue on the first run, and its removal pull request on the second.

## Running the checks locally

Node 24 or later:

```sh
npm ci
npm test                        # the checks' own tests
npm run check -- --base <file>  # the pull request's check of catalog.json, against the base branch's catalog.json
npm run lint:workflows          # actionlint and zizmor, as the pull request's workflows job runs them (needs Docker)
```

`SCHEMAS` names the branch, tag or commit of MythicScribe whose schemas for authors they check with, or a local checkout of MythicScribe (`main` by default); `DATASETS`, the URL or local file of the Published datasets that the replaced names are listed against. The calls that open and close issues and pull requests (`scripts/lib/github.js`) run only on GitHub; the tests stub them.

## License

`catalog.json` and this repo are under [CC0 1.0](LICENSE). Each Custom dataset that an entry links to stays under its publisher's `license`.
