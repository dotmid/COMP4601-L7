const fs = require('fs');
const path = require('path');

const VALID_DATASETS = ['test', 'test2', 'test3', 'testa'];
const DATASET_FILES = {
  test: 'test.txt',
  test2: 'test2.txt',
  test3: 'test3.txt',
  testa: 'testa.txt',
};

function parseDataset(datasetName) {
  if (!VALID_DATASETS.includes(datasetName)) {
    throw new Error('Invalid dataset: ' + datasetName);
  }

  const dataDir = path.join(__dirname, '..');
  const filepath = path.join(dataDir, DATASET_FILES[datasetName]);
  const content = fs.readFileSync(filepath, 'utf-8');
  const lines = content.trim().split('\n');

  const numUsers = parseInt(lines[0].split(' ')[0], 10);
  const numItems = parseInt(lines[0].split(' ')[1], 10);
  const users = lines[1].trim().split(/\s+/);
  const items = lines[2].trim().split(/\s+/);

  const ratings = [];
  for (let row = 0; row < numUsers; row++) {
    const line = lines[3 + row].trim().split(/\s+/);
    const rowRatings = [];
    for (let col = 0; col < numItems; col++) {
      rowRatings.push(parseInt(line[col], 10));
    }
    ratings.push(rowRatings);
  }

  return { users, items, ratings };
}

module.exports = {
  parseDataset,
  VALID_DATASETS,
};