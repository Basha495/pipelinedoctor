// npm runs this before the tests ("pretest" in package.json). The first download of MongoDB can take
// minutes. Inside a test it would count towards that test's 60 seconds, and the test would fail.
import { downloadMongo } from '../src/db.js';

console.log('Getting MongoDB ready for the tests. The first run downloads it (about 600 MB).');
await downloadMongo();
