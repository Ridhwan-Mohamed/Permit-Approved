// lib/navmesh/utils.js
function isTruthy(input) {
  return Boolean(input);
}

// lib/navmesh/map-parsers/grid-map.js
var GridMap = class {
  constructor(map, isWalkable, tileWidth, tileHeight) {
    this.map = map;
    this.isWalkableTest = isWalkable;
    this.height = map.length;
    this.width = map[0].length;
    this.tileWidth = tileWidth;
    this.tileHeight = tileHeight;
  }
  forEach(fn) {
    this.map.forEach((row, y) => {
      row.forEach((col, x) => {
        fn(x, y, this.map[y][x]);
      });
    });
  }
  isInGrid(x, y) {
    return x >= 0 && x < this.width && y >= 0 && y < this.height;
  }
  isWalkable(x, y) {
    return this.isInGrid(x, y) && this.isWalkableTest(this.map[y][x], x, y);
  }
  isBlocked(x, y) {
    return this.isInGrid(x, y) && !this.isWalkableTest(this.map[y][x], x, y);
  }
  isBlockedAtWorld(worldX, worldY) {
    return this.isBlocked(this.getGridX(worldX), this.getGridY(worldY));
  }
  getGridX(worldX) {
    return Math.floor(worldX / this.tileWidth);
  }
  getGridY(worldY) {
    return Math.floor(worldY / this.tileHeight);
  }
  getGridXY(worldX, worldY) {
    return { x: this.getGridX(worldX), y: this.getGridY(worldY) };
  }
  getWorldX(gridX) {
    return gridX * this.tileWidth;
  }
  getWorldY(gridY) {
    return gridY * this.tileHeight;
  }
  getWorldXY(gridX, gridY) {
    return { x: this.getWorldX(gridX), y: this.getWorldY(gridY) };
  }
};

// lib/navmesh/map-parsers/point-queue.js
var WalkableCells = class {
  constructor(width, height) {
    this.width = width;
    this.height = height;
    this.open = new Uint8Array(width * height);
    this.head = 0;
    this.count = 0;
  }
  add({ x, y }) {
    const i = y * this.width + x;
    if (!this.open[i]) {
      this.open[i] = 1;
      this.count++;
    }
  }
  shift() {
    if (!this.count) return void 0;
    while (!this.open[this.head]) this.head++;
    const i = this.head++;
    this.open[i] = 0;
    this.count--;
    return { x: i % this.width, y: Math.floor(i / this.width) };
  }
  isEmpty() {
    return this.count === 0;
  }
  containsAllPoints(points) {
    for (const { x, y } of points) {
      if (x < 0 || x >= this.width || y < 0 || y >= this.height || !this.open[y * this.width + x]) return false;
    }
    return true;
  }
  removePoints(points) {
    for (const { x, y } of points) this.open[y * this.width + x] = 0;
    this.count -= points.length;
  }
};

// lib/navmesh/map-parsers/rectangle-hull.js
var RectangleHull = class {
  constructor(x, y, width, height) {
    this.x = x;
    this.y = y;
    this.width = width;
    this.height = height;
  }
  setPosition(x, y) {
    this.x = x;
    this.y = y;
  }
  setSize(width, height) {
    this.width = width;
    this.height = height;
  }
  set(left, top, width, height) {
    this.setPosition(left, top);
    this.setSize(width, height);
  }
  get left() {
    return this.x;
  }
  set left(val) {
    this.x = val;
  }
  get top() {
    return this.y;
  }
  set top(val) {
    this.y = val;
  }
  // TODO: make consistent. Either left/right should both resize or they should both just reposition
  get right() {
    return this.x + this.width;
  }
  set right(val) {
    this.width = val - this.x;
  }
  get bottom() {
    return this.y + this.height;
  }
  set bottom(val) {
    this.height = val - this.top;
  }
  get center() {
    return { x: (this.x + this.right) / 2, y: (this.y + this.bottom) / 2 };
  }
  doesOverlap(otherHull) {
    return !(this.right < otherHull.x || this.x > otherHull.right || this.y > otherHull.bottom || this.bottom < otherHull.y);
  }
  /**
   * Attempt to merge another hull into this one. If they share an edge, `this` will be extended to
   * contain `otherHull`.
   * @param otherHull
   */
  attemptMergeIn(otherHull) {
    const horizontalMatch = this.x === otherHull.x && this.width === otherHull.width;
    const verticalMatch = this.y === otherHull.y && this.height === otherHull.height;
    if (horizontalMatch && this.top === otherHull.bottom) {
      this.height += otherHull.height;
      this.y = otherHull.y;
      return true;
    }
    if (horizontalMatch && this.bottom === otherHull.top) {
      this.bottom = otherHull.bottom;
      return true;
    }
    if (verticalMatch && this.left === otherHull.right) {
      this.width += otherHull.width;
      this.x = otherHull.x;
      return true;
    }
    if (verticalMatch && this.right === otherHull.left) {
      this.right = otherHull.right;
      return true;
    }
    return false;
  }
  toPoints() {
    const { left, right, top, bottom } = this;
    return [
      { x: left, y: top },
      { x: right, y: top },
      { x: right, y: bottom },
      { x: left, y: bottom }
    ];
  }
};

// lib/navmesh/map-parsers/build-polys-from-grid-map.js
function buildPolysFromGridMap(map, tileWidth = 1, tileHeight = 1, isWalkable = isTruthy, shrinkAmount = 0) {
  const gridMap = new GridMap(map, isWalkable, tileWidth, tileHeight);
  if (shrinkAmount >= tileWidth || shrinkAmount >= tileHeight) {
    throw new Error(`navmesh: Unsupported shrink amount ${shrinkAmount}. Must be less than tile width and height.`);
  }
  let hulls = buildInitialHulls(gridMap);
  if (shrinkAmount > 0) {
    hulls = shrinkHulls(hulls, gridMap, shrinkAmount);
  }
  return hulls.map((hull) => hull.toPoints());
}
function buildInitialHulls(gridMap) {
  const walkableQueue = new WalkableCells(gridMap.width, gridMap.height);
  const { tileWidth, tileHeight } = gridMap;
  const hulls = [];
  let currentHull;
  gridMap.forEach((x, y) => {
    if (gridMap.isWalkable(x, y))
      walkableQueue.add({ x, y });
  });
  const getExtensionPoints = (hull, dir) => {
    const { top, left, right, bottom } = hull;
    let points = [];
    if (dir === "top") {
      for (let x = left; x <= right - 1; x++)
        points.push({ x, y: top });
    } else if (dir === "bottom") {
      for (let x = left; x <= right - 1; x++)
        points.push({ x, y: bottom });
    } else if (dir === "left") {
      for (let y = top; y <= bottom - 1; y++)
        points.push({ x: left, y });
    } else if (dir === "right") {
      for (let y = top; y <= bottom - 1; y++)
        points.push({ x: right, y });
    } else {
      throw new Error(`Invalid dir "${dir}" for extend`);
    }
    return points;
  };
  const extendHullInDirection = (hull, dir) => {
    if (dir === "top")
      hull.y -= 1;
    else if (dir === "bottom")
      hull.bottom += 1;
    else if (dir === "left")
      hull.x -= 1;
    else if (dir === "right")
      hull.right += 1;
    else
      throw new Error(`Invalid dir "${dir}" for extend`);
  };
  const attemptExtension = (hull, dir) => {
    const neighborPoints = getExtensionPoints(hull, dir);
    const canExtend = walkableQueue.containsAllPoints(neighborPoints);
    if (canExtend) {
      extendHullInDirection(hull, dir);
      walkableQueue.removePoints(neighborPoints);
    }
    return canExtend;
  };
  while (!walkableQueue.isEmpty()) {
    const tile = walkableQueue.shift();
    if (tile === void 0)
      break;
    currentHull = new RectangleHull(tile.x, tile.y, 1, 1);
    let needsExtensionCheck = true;
    while (needsExtensionCheck) {
      const extendedTop = attemptExtension(currentHull, "top");
      const extendedRight = attemptExtension(currentHull, "right");
      const extendedLeft = attemptExtension(currentHull, "left");
      const extendedBottom = attemptExtension(currentHull, "bottom");
      needsExtensionCheck = extendedTop || extendedBottom || extendedLeft || extendedRight;
    }
    currentHull.setPosition(currentHull.x * tileWidth, currentHull.y * tileHeight);
    currentHull.setSize(currentHull.width * tileWidth, currentHull.height * tileHeight);
    hulls.push(currentHull);
  }
  return hulls;
}
function shrinkHull(hull, gridMap, shrinkAmount, tileWidth, tileHeight) {
  const s = shrinkAmount;
  const halfWidth = tileWidth / 2;
  const halfHeight = tileHeight / 2;
  const { left, top, right, bottom } = hull;
  const info = {
    left: false,
    right: false,
    top: false,
    bottom: false,
    topLeft: gridMap.isBlockedAtWorld(left - s, top - s),
    topRight: gridMap.isBlockedAtWorld(right + s, top - s),
    bottomLeft: gridMap.isBlockedAtWorld(left - s, bottom + s),
    bottomRight: gridMap.isBlockedAtWorld(right + s, bottom + s)
  };
  for (let y = top + halfHeight; y < bottom; y += halfHeight) {
    if (gridMap.isBlockedAtWorld(left - s, y)) {
      info.left = true;
      break;
    }
  }
  for (let y = top + halfHeight; y < bottom; y += halfHeight) {
    if (gridMap.isBlockedAtWorld(right + s, y)) {
      info.right = true;
      break;
    }
  }
  for (let x = left + halfWidth; x < right; x += halfWidth) {
    if (gridMap.isBlockedAtWorld(x, top - shrinkAmount)) {
      info.top = true;
      break;
    }
  }
  for (let x = left + halfWidth; x < right; x += halfWidth) {
    if (gridMap.isBlockedAtWorld(x, bottom + shrinkAmount)) {
      info.bottom = true;
      break;
    }
  }
  const shrink = {
    left: info.left,
    right: info.right,
    top: info.top,
    bottom: info.bottom
  };
  if (info.topLeft && !info.left && !info.top) {
    if (hull.width > hull.height)
      shrink.left = true;
    else
      shrink.top = true;
  }
  if (info.topRight && !info.right && !info.top) {
    if (hull.width > hull.height)
      shrink.right = true;
    else
      shrink.top = true;
  }
  if (info.bottomLeft && !info.bottom && !info.left) {
    if (hull.width > hull.height)
      shrink.left = true;
    else
      shrink.bottom = true;
  }
  if (info.bottomRight && !info.bottom && !info.right) {
    if (hull.width > hull.height)
      shrink.right = true;
    else
      shrink.bottom = true;
  }
  if (shrink.left) {
    hull.x += shrinkAmount;
    hull.width -= shrinkAmount;
  }
  if (shrink.top) {
    hull.y += shrinkAmount;
    hull.height -= shrinkAmount;
  }
  if (shrink.right) {
    hull.width -= shrinkAmount;
  }
  if (shrink.bottom) {
    hull.height -= shrinkAmount;
  }
  return shrink;
}
function shrinkHulls(hulls, gridMap, shrinkAmount) {
  const { tileHeight, tileWidth } = gridMap;
  const newHulls = [];
  const finalHulls = [];
  hulls.forEach((hull, hullIndex) => {
    const th = tileHeight;
    const tw = tileWidth;
    const tLeft = gridMap.getGridX(hull.x);
    const tTop = gridMap.getGridY(hull.y);
    const tBottom = gridMap.getGridY(hull.bottom);
    const tRight = gridMap.getGridX(hull.right);
    const shrink = shrinkHull(hull, gridMap, shrinkAmount, tileWidth, tileHeight);
    if (hull.left >= hull.right || hull.top >= hull.bottom)
      return;
    finalHulls.push(hull);
    const newVerticalHulls = [];
    const newHorizontalHulls = [];
    const addHull = (x, y, w, h) => {
      const hull2 = new RectangleHull(x, y, w, h);
      if (w > h)
        newHorizontalHulls.push(hull2);
      else
        newVerticalHulls.push(hull2);
    };
    if (shrink.left) {
      const x = hull.left - shrinkAmount;
      let startY = tTop;
      let endY = startY - 1;
      for (let y = tTop; y < tBottom; y++) {
        if (gridMap.isBlocked(tLeft - 1, y)) {
          if (startY <= endY) {
            addHull(x, startY * th, shrinkAmount, (endY - startY + 1) * th);
          }
          startY = y + 1;
        } else {
          endY = y;
        }
      }
      if (startY <= endY) {
        addHull(x, startY * th, shrinkAmount, (endY - startY + 1) * th);
      }
    }
    if (shrink.right) {
      const x = hull.right;
      let startY = tTop;
      let endY = startY - 1;
      for (let y = tTop; y < tBottom; y++) {
        if (gridMap.isBlocked(tRight, y)) {
          if (startY <= endY) {
            addHull(x, startY * th, shrinkAmount, (endY - startY + 1) * th);
          }
          startY = y + 1;
        } else {
          endY = y;
        }
      }
      if (startY <= endY) {
        addHull(x, startY * th, shrinkAmount, (endY - startY + 1) * th);
      }
    }
    if (shrink.top) {
      const y = hull.top - shrinkAmount;
      let startX = tLeft;
      let endX = startX - 1;
      for (let x = tLeft; x < tRight; x++) {
        if (gridMap.isBlocked(x, tTop - 1)) {
          if (startX <= endX) {
            addHull(startX * tw, y, (endX - startX + 1) * th, shrinkAmount);
          }
          startX = x + 1;
        } else {
          endX = x;
        }
      }
      if (startX <= endX) {
        addHull(startX * tw, y, (endX - startX + 1) * th, shrinkAmount);
      }
    }
    if (shrink.bottom) {
      const y = hull.bottom;
      let startX = tLeft;
      let endX = startX - 1;
      for (let x = tLeft; x < tRight; x++) {
        if (gridMap.isBlocked(x, tBottom)) {
          if (startX <= endX) {
            addHull(startX * tw, y, (endX - startX + 1) * th, shrinkAmount);
          }
          startX = x + 1;
        } else {
          endX = x;
        }
      }
      if (startX <= endX) {
        addHull(startX * tw, y, (endX - startX + 1) * th, shrinkAmount);
      }
    }
    newHorizontalHulls.forEach((hh) => {
      newVerticalHulls.forEach((vh) => {
        if (hh.doesOverlap(vh)) {
          const isBottomSide = hh.y > vh.y;
          if (isBottomSide)
            vh.height -= shrinkAmount;
          else
            vh.top += shrinkAmount;
        }
      });
    });
    [...newHorizontalHulls, ...newVerticalHulls].forEach((hull2) => {
      shrinkHull(hull2, gridMap, shrinkAmount, tileWidth, tileHeight);
      if (hull2.left >= hull2.right || hull2.top >= hull2.bottom)
        return;
      newHulls.push(hull2);
    });
  });
  for (let i = 0; i < newHulls.length; i++) {
    let wasMerged = false;
    for (const mainHull of hulls) {
      wasMerged = mainHull.attemptMergeIn(newHulls[i]);
      if (wasMerged)
        break;
    }
    if (wasMerged)
      continue;
    for (let j = i + 1; j < newHulls.length; j++) {
      wasMerged = newHulls[j].attemptMergeIn(newHulls[i]);
      if (wasMerged)
        break;
    }
    if (!wasMerged)
      finalHulls.push(newHulls[i]);
  }
  return finalHulls;
}

// UI/UIConstants.js
var UI_ITEM_TYPES = {
  unclean_water: {
    name: "unclean_water",
    icon: "uncleanWaterIcon",
    description: "Water from a unclean source, for farming",
    cooksTo: "clean_water",
    label: "Unclean Water",
    stacks: 12,
    moneyValue: 1
  },
  clean_water: {
    name: "clean_water",
    icon: "waterIcon",
    label: "Clean Water",
    description: "Safe drinking water",
    stacks: 12,
    moneyValue: 2
  },
  food: {
    name: "food",
    icon: "foodIcon",
    description: "Cooked rations",
    label: "Food",
    stacks: 12,
    moneyValue: 3
  },
  rawFood: {
    name: "rawFood",
    icon: "foodIcon",
    description: "Uncooked rations",
    label: "Raw Food",
    cooksTo: "food",
    stacks: 12,
    moneyValue: 2
  },
  wood: {
    name: "wood",
    icon: "woodIcon",
    label: "Wood",
    description: "Basic fuel for ovens",
    stacks: 5,
    moneyValue: 10
  },
  stone: {
    name: "stone",
    icon: "stoneIcon",
    label: "Stone",
    description: "Construction material",
    stacks: 5,
    moneyValue: 10
  },
  crop: {
    name: "crop",
    icon: "foodIcon",
    description: "Wheat",
    label: "Crop",
    stacks: 10,
    food: true,
    foodValue: 1,
    moneyValue: 2
  },
  seedCrop: {
    name: "seedCrop",
    stacks: 8,
    label: "Crop Seed",
    icon: "seeds",
    food: false,
    seed: true,
    moneyValue: 1
  },
  seedBerry: {
    name: "seedBerry",
    label: "Berry Seed",
    stacks: 8,
    icon: "berry",
    food: false,
    seed: true,
    moneyValue: 2
  }
};

// overworld/PrototypeMode.js
var search = typeof window === "undefined" ? "" : window.location?.search;
var IS_OVERWORLD = new URLSearchParams(search).get("mode") === "overworld";

// overworld/CampaignRules.js
var CAMPAIGN_ECONOMY = Object.freeze({
  // Balanced passive dawn stipend (keeps voyage moving without letting AFK camping beat exploring).
  passiveDawnCash: 60,
  // Modest per-kill bounties in overworld mode so defending raids and storming forts pays out.
  repeatableNightRaidKillReward: 10,
  enemyKillRewards: Object.freeze({
    raider: 10,
    hunter: 14,
    bomber: 18,
    grunt: 15,
    fortgrunt: 15
  }),
  // Defended night spectacle: 1 free non-stockpilable repair on a damaged section.
  freeNightRepairsPerDefendedNight: 1,
  // Frozen ore vein payout per location ($40 x 3 = $120).
  frozenGoldVeinPayout: 120,
  // Once-per-market posted export commission: 6 surplus grain -> $120.
  marketCommissionGrainRequired: 6,
  marketCommissionPayout: 120,
  // Crew-size recruit pricing (based on crew size AFTER hiring).
  recruitBaseFreeThreshold: 6,
  // base cost through size 6
  recruitStepPerExtraHead: 0.1,
  // +10% per head above 6
  recruitMaxPremium: 0.5,
  // capped at +50%
  // Weak starter tower watch (Day-2 novice safety net; cannot hold Night 3+ alone).
  towerWatch: Object.freeze({
    enabled: true,
    maxDamagePerShot: 14,
    cooldownMs: 1450,
    rangeTiles: 7.5,
    maxNightlyDamageBudget: 240
    // enough to cushion 2-3 raiders on Night 2, never solos Night 3+
  })
});
var RECRUIT_BASE_PRICES = Object.freeze({
  villager: 65,
  farmer: 75,
  builder: 85,
  forager: 80,
  fireman: 80,
  stoker: 80,
  cook: 80,
  brawler: 100,
  blademaster: 200,
  gunslinger: 280
});
var SIEGE_ROUTES = Object.freeze({
  ram: Object.freeze({
    id: "ram",
    pillar: "Military",
    label: "Breach Ram",
    description: "Extends a rim-mounted Breach Ram to punch one doorway in the facing fort wall.",
    trialGroup: "primary",
    woodCost: 6,
    stoneCost: 2,
    moneyCost: 0,
    mealSurplusCost: 0,
    requiresFacingRim: true,
    wallBreachCount: 1,
    directTowerDamage: 0
  }),
  volunteers: Object.freeze({
    id: "volunteers",
    pillar: "Farming",
    label: "Provisioned Volunteers",
    description: "Send surplus local meals above tomorrow's reserve across the gangway to field temporary allied volunteers for this siege.",
    trialGroup: "primary",
    woodCost: 0,
    stoneCost: 0,
    moneyCost: 0,
    mealSurplusCost: 6,
    volunteerCount: 3,
    volunteerHp: 110,
    volunteerDamage: 16,
    maxUsesPerSiege: 1,
    temporaryOnly: true
  }),
  gunboat: Object.freeze({
    id: "gunboat",
    pillar: "Trade",
    label: "Gunboat Broadside",
    description: "Call a market-contracted gunboat broadside along one approach to silence its marked battery during the crossing.",
    trialGroup: "secondary",
    woodCost: 0,
    stoneCost: 0,
    moneyCost: 110,
    mealSurplusCost: 0,
    requiresMarketContract: true,
    salvos: 1,
    batteryDisableDurationMs: 14e3,
    gateDamage: 140
  }),
  bridge: Object.freeze({
    id: "bridge",
    pillar: "Fortification",
    label: "Armoured Bridge",
    description: "Anchor an armoured bridge on the facing rim, extending your town battery's firing line into the keep while Builders maintain it.",
    trialGroup: "secondary",
    woodCost: 4,
    stoneCost: 6,
    moneyCost: 40,
    mealSurplusCost: 0,
    requiresFacingRim: true,
    bridgeMaxHp: 260,
    batteryRangeBonusTiles: 9
  })
});
var BYLAW_CATALOG = Object.freeze({
  declared_as_luggage: Object.freeze({
    id: "declared_as_luggage",
    name: "Declared as Luggage",
    kind: "active",
    rule: "Pack one eligible town building during relocation and place it freely on arrival.",
    costText: "Consumed on next relocation",
    actionLabel: "Pack Building",
    maxCharges: 1
  }),
  overnight_parking: Object.freeze({
    id: "overnight_parking",
    name: "Overnight Parking",
    kind: "active",
    rule: "Forfeit today's daily move to erect temporary timber barricades on the warned flank until dawn.",
    costText: "Spends today's move",
    actionLabel: "Barricade Flank",
    maxCharges: 1
  }),
  rain_check: Object.freeze({
    id: "rain_check",
    name: "Rain Check",
    kind: "active",
    rule: "Reserve one Market purchase or export commission and execute it after departing.",
    costText: "1 deferred Market order",
    actionLabel: "Use Rain Check",
    maxCharges: 1
  }),
  double_shift: Object.freeze({
    id: "double_shift",
    name: "Double Shift",
    kind: "active",
    rule: "Your Cook completes a second kettle or baking batch on the same log, then rests until dusk.",
    costText: "Cook pauses after 2nd batch",
    actionLabel: "Order Double Shift",
    maxCharges: 1
  }),
  salvage_rights: Object.freeze({
    id: "salvage_rights",
    name: "Salvage Rights",
    kind: "active",
    rule: "Convert tonight's free wall repair into a movable spare barricade that expires at next dusk.",
    costText: "Uses free night repair",
    actionLabel: "Place Spare Barricade",
    maxCharges: 1
  })
});

// balance/GameBalance.js
var RECRUIT_BASE_COSTS = Object.freeze({
  villager: 75,
  farmer: 90,
  builder: 110,
  forager: 100,
  fireman: 100,
  brawler: 140,
  blademaster: 300,
  gunslinger: 450
});
var STORAGE_SELL_PRICE_TABLE = Object.freeze({
  clean_water: 9,
  unclean_water: 9,
  food: 15,
  rawFood: 10,
  crop: 6,
  wood: 10,
  stone: 10,
  seedCrop: 1,
  seedBerry: 2
});
var CONTRACT_BASE_MONEY_COSTS = Object.freeze({
  FARM: 100,
  FOREST: 120,
  ROCK: 140,
  MARKET: 180,
  MILITIA: 220
});
var PRESSURE_MONEY_COSTS = Object.freeze({
  1: 90,
  2: 160,
  3: 240
});
var MILITIA_MONEY_COSTS = Object.freeze({
  1: 220,
  2: 275,
  3: 385
});
var PRESSURE_CLEAR_BONUSES = Object.freeze({
  1: 60,
  2: 100,
  3: 145
});
var ENEMY_KILL_REWARDS = Object.freeze({
  raider: 18,
  hunter: 26,
  bomber: 32,
  grunt: 22,
  fortgrunt: 22
});
var NIGHT_HORDE_TOTALS = Object.freeze([3, 4, 6, 7, 8, 9, 10]);
var NIGHT_HORDE_LANES = Object.freeze([1, 1, 2, 2, 3, 3, 4]);

// constants.js
var FLOORDEPTH = 2;
var BLOCKDEPTH = FLOORDEPTH + 1;
var SQUARESIZE = 32;
var CHUNK_SIZE = 60;
var EDGE_RATIO = CHUNK_SIZE / 8;
var TILE_TYPES = {
  grass: {
    name: "grass",
    spread: true,
    block: false,
    complex: true,
    grid: 1,
    interior: 1,
    sides: { up: 99, down: 100, left: 101, right: 102 },
    corners: { topLeft: 103, topRight: 104, bottomLeft: 105, bottomRight: 106 },
    depth: FLOORDEPTH,
    assets: {
      interior: { key: "grass_interior", sheet: false },
      edge: { key: "grass_edge_water", sheet: false },
      corner: { key: "grass_corner_water", sheet: false },
      innerCorner: {
        water: { key: "grass_inner_corner_water", sheet: false }
      }
    }
  },
  dark_grass: {
    name: "dark_grass",
    spread: true,
    block: false,
    complex: true,
    grid: 108,
    interior: 108,
    sides: { up: 109, down: 110, left: 111, right: 112 },
    corners: { topLeft: 113, topRight: 114, bottomLeft: 115, bottomRight: 116 },
    innerCorners: { topLeft: 117, topRight: 118, bottomRight: 119, bottomLeft: 120 },
    depth: FLOORDEPTH,
    assets: {
      interior: { key: "darkgrass_interior", sheet: false },
      edge: {
        grass: { key: "darkgrass_edge_grass", sheet: false },
        water: { key: "darkgrass_edge_water", sheet: false },
        shoreGrass: { key: "darkgrass_shore_edge_grass", sheet: false }
      },
      corner: {
        water: { key: "darkgrass_corner_water", sheet: false }
      },
      innerCorner: {
        water: { key: "darkgrass_inner_corner_water", sheet: false }
      }
    }
  },
  wall: {
    name: "wall",
    interior: 2,
    sides: { up: 3, down: 4, left: 5, right: 6 },
    corners: { topLeft: 7, topRight: 8, bottomLeft: 9, bottomRight: 10 },
    complex: true,
    price: { stone: 1 },
    cost: { stone: 1 },
    spread: true,
    block: true,
    grid: 2,
    depth: BLOCKDEPTH,
    spriteSheet: true,
    lenX: 1,
    lenY: 1,
    // OPTIONAL but recommended: new per-piece assets you mentioned
    // (keeps numeric mapping for grid/TILE_MAP but draw can use assets)
    assets: {
      interior: { key: "wall_interior", sheet: false },
      edge: { key: "wall_edge", sheet: false },
      // "top edge" source; map.js flips/rotates
      corner: { key: "wall_corner", sheet: false }
      // "top-left corner" source; map.js flips/rotates
    }
  },
  sand: {
    name: "sand",
    value: "image1",
    spread: false,
    block: true,
    complex: false,
    grid: 11,
    lenX: 3,
    lenY: 3,
    price: 10,
    depth: BLOCKDEPTH
  },
  pine: {
    name: "pine",
    value: "pine3",
    price: 50,
    spread: false,
    block: true,
    complex: false,
    grid: 12,
    lenX: 2,
    lenY: 2,
    depth: BLOCKDEPTH + 2,
    resource: UI_ITEM_TYPES.wood,
    images: ["pine1", "pine2", "pine3"]
  },
  turret: {
    name: "turret",
    value: ["image7", "image7a"],
    spread: false,
    block: true,
    complex: false,
    grid: 13,
    lenX: 2,
    lenY: 2,
    price: 200,
    depth: BLOCKDEPTH
  },
  catapult: {
    name: "catapult",
    value: ["catapult_base", "catapult_top"],
    spread: false,
    block: true,
    complex: false,
    grid: 107,
    lenX: 2,
    lenY: 2,
    price: 350,
    depth: BLOCKDEPTH,
    maxHealth: 420
  },
  // ── Dirt (complex, numbered + island; draw uses assets, not TILE_ARR) ──
  dirt: {
    name: "dirt",
    spread: true,
    block: false,
    complex: true,
    grid: 14,
    // interior code
    interior: 14,
    // interior
    island: 15,
    // island (cap)
    sides: { up: 16, down: 17, left: 18, right: 19 },
    corners: { topLeft: 20, topRight: 21, bottomLeft: 22, bottomRight: 23 },
    innerCorners: { topLeft: 81, topRight: 82, bottomRight: 83, bottomLeft: 84 },
    diagJoins: { nwSe: 85, neSw: 86 },
    depth: FLOORDEPTH,
    assets: {
      interior: { key: "dirt_interior", sheet: false },
      edge: {
        grass: { key: "dirt_edge_grass", sheet: false },
        water: { key: "dirt_edge_water", sheet: false },
        shoreGrass: { key: "dirt_shore_edge_grass", sheet: false }
      },
      corner: {
        grass: { key: "dirt_corner_grass", sheet: false },
        water: { key: "dirt_corner_water", sheet: false }
      },
      innerCorner: {
        grass: { key: "dirt_inner_corner", sheet: false },
        water: { key: "dirt_inner_corner_water", sheet: false }
      },
      diagJoin: { key: "dirt_diag_join", sheet: false }
    }
  },
  // ── Water (complex, numbered + island; draw uses assets, not TILE_ARR) ──
  water: {
    name: "water",
    spriteSheet: true,
    // interior is animated
    spread: true,
    block: false,
    complex: true,
    grid: 24,
    // interior code
    interior: 24,
    // interior
    island: 25,
    // island (cap)
    sides: { up: 26, down: 27, left: 28, right: 29 },
    corners: { topLeft: 30, topRight: 31, bottomLeft: 32, bottomRight: 33 },
    depth: BLOCKDEPTH,
    assets: {
      interior: { key: "water", sheet: true, anim: "water" }
    }
  },
  house1: {
    name: "house1",
    value: "house1",
    spriteSheet: false,
    spread: false,
    block: true,
    complex: false,
    grid: 34,
    depth: BLOCKDEPTH,
    lenX: 2,
    lenY: 2,
    cost: { wood: 4, stone: 4 }
  },
  house2: {
    name: "house2",
    value: "house2",
    spriteSheet: false,
    spread: false,
    block: true,
    complex: false,
    grid: 35,
    depth: BLOCKDEPTH,
    lenX: 2,
    lenY: 2,
    cost: { wood: 4, stone: 4 }
  },
  well: {
    name: "well",
    value: "well",
    spriteSheet: false,
    spread: false,
    block: true,
    complex: false,
    grid: 36,
    depth: BLOCKDEPTH,
    lenX: 4,
    lenY: 4
  },
  // ── Road (NEW: complex, interior/edge/corner/island; interior kept at 37) ──
  road: {
    name: "road",
    spread: true,
    block: false,
    complex: true,
    grid: 37,
    // interior code (kept the same)
    interior: 37,
    // interior
    island: 48,
    // island (cap)
    sides: { up: 49, down: 50, left: 51, right: 52 },
    corners: { topLeft: 53, topRight: 54, bottomLeft: 55, bottomRight: 56 },
    innerCorners: { topLeft: 87, topRight: 88, bottomRight: 89, bottomLeft: 90 },
    diagJoins: { nwSe: 91, neSw: 92 },
    depth: FLOORDEPTH,
    assets: {
      interior: { key: "road_interior", sheet: false },
      edge: {
        grass: { key: "road_edge_grass", sheet: false },
        water: { key: "road_edge_water", sheet: false },
        shoreGrass: { key: "road_shore_edge_grass", sheet: false }
      },
      corner: {
        grass: { key: "road_corner_grass", sheet: false },
        water: { key: "road_corner_water", sheet: false }
      },
      innerCorner: {
        grass: { key: "road_inner_corner", sheet: false },
        water: { key: "road_inner_corner_water", sheet: false }
      },
      diagJoin: { key: "road_diag_join", sheet: false }
    }
  },
  player: {
    name: "player",
    block: true,
    value: "image9",
    depth: BLOCKDEPTH + 1,
    lenX: 1,
    lenY: 1
  },
  crops: {
    name: "crops",
    block: false,
    value: "crops",
    spriteSheet: true,
    depth: FLOORDEPTH,
    spread: true,
    complex: false,
    price: 5,
    grid: 38
  },
  grassCrop: {
    name: "grassCrop",
    spread: true,
    block: false,
    complex: false,
    grid: 39,
    depth: FLOORDEPTH,
    interactable: true
  },
  grassBerry: {
    name: "grassBerry",
    spread: true,
    block: false,
    complex: false,
    grid: 40,
    depth: FLOORDEPTH,
    interactable: true
  },
  spawn: {
    name: "spawn",
    value: "spawn",
    spriteSheet: false,
    spread: false,
    block: false,
    complex: false,
    grid: 41,
    depth: BLOCKDEPTH,
    lenX: 1,
    lenY: 1
  },
  clayOven: {
    name: "clayOven",
    value: "clayOven",
    spriteSheet: true,
    spread: false,
    block: true,
    complex: false,
    grid: 42,
    depth: BLOCKDEPTH,
    lenX: 2,
    lenY: 2,
    cost: { stone: 4 }
  },
  storage: {
    name: "storage",
    value: "storage",
    spriteSheet: false,
    spread: false,
    block: true,
    complex: false,
    grid: 43,
    depth: BLOCKDEPTH,
    lenX: 2,
    lenY: 2,
    cost: { wood: 4 }
  },
  grassWood: {
    name: "grassWood",
    spread: true,
    block: false,
    complex: false,
    grid: 44,
    depth: FLOORDEPTH,
    interactable: true
  },
  grassRock: {
    name: "grassRock",
    spread: true,
    block: false,
    complex: false,
    grid: 45,
    depth: FLOORDEPTH,
    interactable: true
  },
  rock: {
    name: "rock",
    value: "rock3",
    spread: false,
    block: true,
    complex: false,
    grid: 46,
    lenX: 2,
    lenY: 2,
    depth: BLOCKDEPTH + 2,
    resource: UI_ITEM_TYPES.stone,
    images: ["rock1", "rock2", "rock3"]
  },
  goldOre: {
    name: "goldOre",
    label: "gold ore",
    value: "gold_ore3",
    spread: false,
    block: true,
    complex: false,
    grid: 121,
    lenX: 2,
    lenY: 2,
    depth: BLOCKDEPTH + 2,
    resource: null,
    gatherDuration: 4200,
    images: ["gold_ore1", "gold_ore2", "gold_ore3"]
  },
  construction: {
    name: "construction",
    value: "construction",
    spread: false,
    block: true,
    complex: false,
    grid: 47,
    lenX: 4,
    lenY: 4,
    depth: BLOCKDEPTH + 2
  },
  woodWall: {
    name: "woodWall",
    interior: 57,
    sides: { up: 58, down: 59, left: 60, right: 61 },
    corners: { topLeft: 62, topRight: 63, bottomLeft: 64, bottomRight: 65 },
    complex: true,
    price: { wood: 1 },
    spread: true,
    block: true,
    grid: 57,
    // IMPORTANT: used in MapFromImage “blocked” check if you add it
    depth: BLOCKDEPTH,
    cost: { wood: 1 },
    // for your UI counters
    spriteSheet: true,
    lenX: 1,
    lenY: 1,
    // OPTIONAL recommended per-piece assets (your new naming scheme)
    assets: {
      interior: { key: "woodWall_interior", sheet: false },
      edge: { key: "woodWall_edge", sheet: false },
      corner: { key: "woodWall_corner", sheet: false }
      // door can be separate later: { key:'woodWall_door', ... }
    }
  },
  // --- DOORS (NOT blocked; spriteSheet w/ 2 frames) ---
  wall_door: {
    value: "wall_door",
    name: "wall_door",
    grid: 66,
    // new numeric id
    block: false,
    // IMPORTANT: doors do NOT block navmesh
    depth: BLOCKDEPTH,
    lenX: 1,
    lenY: 1,
    spriteSheet: true,
    // IMPORTANT: 2-frame sheet
    complex: false,
    price: { stone: 1 },
    cost: { stone: 1 }
  },
  woodWall_door: {
    value: "woodWall_door",
    name: "woodWall_door",
    grid: 67,
    // new numeric id
    block: false,
    depth: BLOCKDEPTH,
    lenX: 1,
    lenY: 1,
    spriteSheet: true,
    complex: false,
    price: { wood: 1 },
    cost: { wood: 1 }
  },
  fort_floor: {
    name: "fort_floor",
    spread: true,
    block: false,
    complex: true,
    grid: 68,
    // interior code (kept the same)
    interior: 68,
    // interior
    island: 69,
    // island (cap)
    sides: { up: 70, down: 71, left: 72, right: 73 },
    corners: { topLeft: 74, topRight: 75, bottomLeft: 76, bottomRight: 77 },
    innerCorners: { topLeft: 93, topRight: 94, bottomRight: 95, bottomLeft: 96 },
    diagJoins: { nwSe: 97, neSw: 98 },
    depth: FLOORDEPTH,
    assets: {
      interior: { key: "dungeon_interior", sheet: false },
      edge: {
        grass: { key: "dungeon_edge_grass", sheet: false },
        water: { key: "dungeon_edge_water", sheet: false },
        shoreGrass: { key: "dungeon_shore_edge_grass", sheet: false }
      },
      corner: {
        grass: { key: "dungeon_corner_grass", sheet: false },
        water: { key: "dungeon_corner_water", sheet: false }
      },
      innerCorner: {
        grass: { key: "dungeon_inner_corner", sheet: false },
        water: { key: "dungeon_inner_corner_water", sheet: false }
      },
      diagJoin: { key: "dungeon_diag_join", sheet: false }
    }
  },
  tower: {
    name: "tower",
    value: "tower",
    displayName: "Town Tower",
    spriteSheet: true,
    spread: false,
    block: true,
    complex: false,
    grid: 78,
    depth: BLOCKDEPTH,
    lenX: 3,
    lenY: 3,
    stayBlocked: true,
    maxHealth: 600,
    cost: { money: 300, wood: 4, stone: 4 }
  },
  // ── Fort enemy buildings (64x64 sheets, 2 frames) ──
  prison: {
    name: "prison",
    value: "prison_closed",
    spriteSheet: true,
    spread: false,
    block: true,
    complex: false,
    grid: 79,
    depth: BLOCKDEPTH,
    lenX: 2,
    lenY: 2,
    maxHealth: 450,
    stayBlocked: true
  },
  bank: {
    name: "bank",
    value: "bank_closed",
    spriteSheet: true,
    spread: false,
    block: true,
    complex: false,
    grid: 80,
    depth: BLOCKDEPTH,
    lenX: 2,
    lenY: 2,
    maxHealth: 500,
    stayBlocked: true
  }
};
var teamSetupArray = {
  smallTeam: [TILE_TYPES.tower, TILE_TYPES.clayOven, TILE_TYPES.house2, TILE_TYPES.house1, TILE_TYPES.storage],
  bigTeam: [TILE_TYPES.well, TILE_TYPES.house1, TILE_TYPES.house2, TILE_TYPES.house1, TILE_TYPES.house1, TILE_TYPES.house2, TILE_TYPES.house1, TILE_TYPES.house2, TILE_TYPES.house1, TILE_TYPES.house2, TILE_TYPES.house1, TILE_TYPES.house1, TILE_TYPES.house2, TILE_TYPES.house1]
};

// workers/navMeshWorker.js
self.onmessage = function(e) {
  const { navGrid, enemyNavGrid, requestId, type } = e.data;
  try {
    const polys = buildPolysFromGridMap(navGrid, SQUARESIZE, SQUARESIZE, void 0, 0);
    if (type === "buildBoth" && Array.isArray(enemyNavGrid)) {
      const enemyPolys = buildPolysFromGridMap(enemyNavGrid, SQUARESIZE, SQUARESIZE, void 0, 0);
      self.postMessage({ success: true, requestId, polys, enemyPolys });
      return;
    }
    self.postMessage({ success: true, requestId, polys });
  } catch (err) {
    self.postMessage({ success: false, requestId, error: err.message });
  }
};
