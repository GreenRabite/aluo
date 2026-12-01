// Entry vote counts can include the same person across multiple anime.
function weightedRating(entries) {
  let weightedSum = 0;
  let totalVotes = 0;
  for (const { score, scored_by: votes } of entries) {
    if (!Number.isFinite(score) || score < 0 || score > 10 ||
        !Number.isInteger(votes) || votes <= 0) continue;
    weightedSum += score * votes;
    totalVotes += votes;
  }
  return {
    weighted_score: totalVotes ? Math.round((weightedSum / totalVotes) * 100) / 100 : null,
    total_rating_votes: totalVotes,
  };
}
module.exports = { weightedRating };
