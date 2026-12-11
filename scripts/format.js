// Writes catalog.json as the check wants it: 4 spaces, a newline at the end.
import * as fs from 'node:fs';

import { formatCatalog } from './lib/catalog.js';

fs.writeFileSync('catalog.json', formatCatalog(JSON.parse(fs.readFileSync('catalog.json', 'utf8'))));
