const { parseDataset } = require('./parser');
const K = 2;
const UNRATED = -1;
const datasetCache = new Map();

function computeUserMeans(ratings) {
  const means = [];
  for (let u = 0; u < ratings.length; u++) {
    let sum = 0;
    let count = 0;
    for (let i = 0; i < ratings[u].length; i++) {
      if (ratings[u][i] !== UNRATED) {
        sum += ratings[u][i];
        count++;
      }
    }
    means.push(count > 0 ? sum / count : 0);
  }
  return means;
}

function pearsonCorrelation(u, v, ratings, userMeans) {
  let sumProduct = 0;
  let sumSqU = 0;
  let sumSqV = 0;
  let count = 0;

  for (let i = 0; i < ratings[u].length; i++) {
    const rUi = ratings[u][i];
    const rVi = ratings[v][i];
    if (rUi !== UNRATED && rVi !== UNRATED) {
      const devU = rUi - userMeans[u];
      const devV = rVi - userMeans[v];
      sumProduct += devU * devV;
      sumSqU += devU * devU;
      sumSqV += devV * devV;
      count++;
    }
  }

  if (count < 2 || sumSqU === 0 || sumSqV === 0) return 0;
  const denom = Math.sqrt(sumSqU) * Math.sqrt(sumSqV);
  return denom === 0 ? 0 : sumProduct / denom;
}

function computeUserSimilarities(ratings, userMeans) {
  const n = ratings.length;
  const sim = Array(n).fill(null).map(() => Array(n).fill(0));
  for (let u = 0; u < n; u++) {
    for (let v = u + 1; v < n; v++) {
      const s = pearsonCorrelation(u, v, ratings, userMeans);
      sim[u][v] = s;
      sim[v][u] = s;
    }
  }
  return sim;
}

function getUserNeighbours(u, itemIndex, ratings, similarities, k) {
  const candidates = [];
  for (let v = 0; v < ratings.length; v++) {
    if (v === u) continue;
    if (ratings[v][itemIndex] === UNRATED) continue;
    candidates.push({
      userIndex: v,
      similarity: similarities[u][v],
      rating: ratings[v][itemIndex],
    });
  }
  candidates.sort((a, b) => b.similarity - a.similarity);
  return candidates.slice(0, k);
}

function predictUserBased(u, itemIndex, ratings, userMeans, similarities, k = K) {
  const neighbours = getUserNeighbours(u, itemIndex, ratings, similarities, k);
  if (neighbours.length === 0) return userMeans[u];

  let weightedSum = 0;
  let simSum = 0;
  for (const { userIndex: v, similarity, rating } of neighbours) {
    const dev = rating - userMeans[v];
    weightedSum += similarity * dev;
    simSum += similarity;
  }

  if (simSum === 0) return userMeans[u];
  return userMeans[u] + weightedSum / simSum;
}

function buildUserPredictionCache(users, items, ratings, userMeans, similarities, k = K) {
  const cache = new Map();
  for (let u = 0; u < ratings.length; u++) {
    for (let i = 0; i < ratings[u].length; i++) {
      if (ratings[u][i] === UNRATED) {
        const key = `${users[u]}:${items[i]}`;
        cache.set(key, predictUserBased(u, i, ratings, userMeans, similarities, k));
      }
    }
  }
  return cache;
}

function adjustedCosineSimilarity(i, j, ratings, userMeans) {
  let sumProduct = 0;
  let sumSqI = 0;
  let sumSqJ = 0;
  let count = 0;

  for (let u = 0; u < ratings.length; u++) {
    const rUi = ratings[u][i];
    const rUj = ratings[u][j];
    if (rUi !== UNRATED && rUj !== UNRATED) {
      const devI = rUi - userMeans[u];
      const devJ = rUj - userMeans[u];
      sumProduct += devI * devJ;
      sumSqI += devI * devI;
      sumSqJ += devJ * devJ;
      count++;
    }
  }

  if (count < 1 || sumSqI === 0 || sumSqJ === 0) return 0;
  return sumProduct / (Math.sqrt(sumSqI) * Math.sqrt(sumSqJ));
}

function computeItemSimilarities(ratings, userMeans) {
  const numItems = ratings[0].length;
  const sim = Array(numItems).fill(null).map(() => Array(numItems).fill(0));
  for (let i = 0; i < numItems; i++) {
    for (let j = i + 1; j < numItems; j++) {
      const s = adjustedCosineSimilarity(i, j, ratings, userMeans);
      sim[i][j] = s;
      sim[j][i] = s;
    }
  }
  return sim;
}


function predictItemBased(u, itemIndex, ratings, itemSimilarities, k = K) {
  const candidates = [];
  for (let j = 0; j < ratings[u].length; j++) {
    if (j === itemIndex) continue;
    if (ratings[u][j] === UNRATED) continue;
    const sim = itemSimilarities[itemIndex][j];
    if (sim <= 0) continue; // considers only sim > 0
    candidates.push({ itemIdx: j, similarity: sim, rating: ratings[u][j] });
  }

  candidates.sort((a, b) => b.similarity - a.similarity);
  const neighbours = candidates.slice(0, k);

  if (neighbours.length === 0) return null;

  let weightedSum = 0;
  let simSum = 0;
  for (const { similarity, rating } of neighbours) {
    weightedSum += similarity * rating;
    simSum += Math.abs(similarity);
  }

  return simSum === 0 ? null : weightedSum / simSum;
}

function buildItemPredictionCache(users, items, ratings, userMeans, itemSimilarities, k = K) {
  const cache = new Map();
  for (let u = 0; u < ratings.length; u++) {
    for (let i = 0; i < ratings[u].length; i++) {
      if (ratings[u][i] === UNRATED) {
        const key = `${users[u]}:${items[i]}`;
        const pred = predictItemBased(u, i, ratings, itemSimilarities, k);
        if (pred !== null) {
          cache.set(key, pred);
        }
      }
    }
  }
  return cache;
}


function getRecommenderState(datasetName) {
  if (datasetCache.has(datasetName)) {
    return datasetCache.get(datasetName);
  }
  const { users, items, ratings } = parseDataset(datasetName);
  const userMeans = computeUserMeans(ratings);

  // User
  const userSimilarities = computeUserSimilarities(ratings, userMeans);
  const userPredictionCache = buildUserPredictionCache(
    users, items, ratings, userMeans, userSimilarities
  );

  // Item
  const itemSimilarities = computeItemSimilarities(ratings, userMeans);
  const itemPredictionCache = buildItemPredictionCache(
    users, items, ratings, userMeans, itemSimilarities
  );

  const state = {
    users,
    items,
    ratings,
    userMeans,
    userSimilarities,
    userPredictionCache,
    itemSimilarities,
    itemPredictionCache,
  };
  datasetCache.set(datasetName, state);
  return state;
}

function getScore(datasetName, userName, itemName, type = 'user') {
  const state = getRecommenderState(datasetName);
  const { users, items, ratings, userPredictionCache, itemPredictionCache } = state;
  const userIndex = users.indexOf(userName);
  const itemIndex = items.indexOf(itemName);

  if (userIndex === -1 || itemIndex === -1) return null;

  const rating = ratings[userIndex][itemIndex];
  if (rating !== UNRATED) {
    return { score: rating, source: 'truth' };
  }

  const key = `${userName}:${itemName}`;
  const cache = type === 'item' ? itemPredictionCache : userPredictionCache;
  const predicted = cache.get(key);

  if (predicted !== undefined) {
    return { score: predicted, source: 'guess' };
  }

  return null;
}

module.exports = {
  getScore,
  getRecommenderState,
  K,
};