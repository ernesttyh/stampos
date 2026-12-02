import test from "node:test";
import assert from "node:assert/strict";
import { nextMilestone, nearRewardBalances, phaseOutDate, rewardDistance } from "../src/lib/programme";
const milestones = [3, 6, 9, 12].map(stamps => ({ stamps, title: `Reward ${stamps}`, label: `${stamps}`, description: "Test" }));
test("progress goes to the next milestone and starts over after a full card", () => {
  for (const [balance, target] of [[0,3],[2,3],[3,6],[6,9],[9,12],[11,12]]) {
    assert.equal(nextMilestone(milestones, balance)?.stamps, target);
    assert.equal(rewardDistance(milestones, balance, 12), target - balance);
  }
  assert.equal(rewardDistance([], 8, 10), 2);
});
test("CRM near-reward audience includes all four milestones", () => {
  assert.deepEqual(nearRewardBalances(milestones, 12), [1,2,4,5,7,8,10,11]);
  assert.deepEqual(nearRewardBalances([], 10), [8,9]);
});
test("the deadline is displayed as the final day of February in Singapore", () => {
  assert.equal(phaseOutDate("2027-02-28"), "28 February 2027");
});
