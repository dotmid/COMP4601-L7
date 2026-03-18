const express = require('express');
const { getScore } = require('./recommender');
const { VALID_DATASETS } = require('./parser');

const app = express();
const PORT = process.env.PORT || 3001;

app.get('/recommendations/:datasetName', (req, res) => {
  const { datasetName } = req.params;
  const { type, user, item } = req.query;

  if (type !== 'user' && type !== 'item') {
    return res.status(400).json({ error: 'type must be "user" or "item"' });
  }
  if (!user || !item) {
    return res.status(400).json({ error: 'user and item query parameters are required' });
  }
  if (!VALID_DATASETS.includes(datasetName)) {
    return res.status(400).json({ error: 'Invalid dataset: ' + datasetName });
  }

  const result = getScore(datasetName, user, item, type);
  if (result === null) {
    return res.status(400).json({ error: 'User or item not found in dataset' });
  }

  res.json({
    score: result.score,
    source: result.source,
  });
});

app.listen(PORT, () => {
  console.log('Server running on http://localhost:' + PORT);
});