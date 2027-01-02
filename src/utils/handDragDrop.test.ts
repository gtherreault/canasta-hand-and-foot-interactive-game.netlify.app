import test from 'node:test';
import assert from 'node:assert/strict';
import { Card, Meld, Rank, Suit } from '../types/canasta';
import {
  evaluateHandDropTarget,
  resolveDraggedCardIds,
  resolveHandDropTarget,
  shouldStartCardDrag,
} from './handDragDrop';

function makeCard(id: string, rank: Rank, suit: Suit = 'spades'): Card {
  return { id, rank, suit };
}

function makeMeld(id: string, rank: Rank, count: number): Meld {
  return {
    id,
    rank,
    cards: Array.from({ length: count }, (_, idx) => makeCard(`${id}_${idx}`, rank)),
  };
}

test('shouldStartCardDrag protects horizontal fan scroll on touch while allowing upward table drags', () => {
  // Horizontal touch swipe inside 1-row fan must NOT hijack scrolling
  assert.equal(
    shouldStartCardDrag({ dx: 28, dy: -4, isWild: false, pointerType: 'touch', layoutMode: 'fan' }),
    false
  );
  // Upward touch drag toward the table starts cleanly
  assert.equal(
    shouldStartCardDrag({ dx: 4, dy: -22, isWild: false, pointerType: 'touch', layoutMode: 'fan' }),
    true
  );
  // Mouse drag activates cleanly in any direction
  assert.equal(
    shouldStartCardDrag({ dx: 12, dy: 2, isWild: false, pointerType: 'mouse', layoutMode: 'fan' }),
    true
  );
  // Wild cards still allow horizontal touch drag for in-hand pairing
  assert.equal(
    shouldStartCardDrag({ dx: 14, dy: 0, isWild: true, pointerType: 'touch', layoutMode: 'fan' }),
    true
  );
});

test('resolveDraggedCardIds drags entire selected group when dragging a selected card, or 1 card otherwise', () => {
  const handIds = ['c1', 'c2', 'c3', 'c4'];
  assert.deepEqual(resolveDraggedCardIds('c2', ['c1', 'c2', 'c3'], handIds), ['c1', 'c2', 'c3']);
  assert.deepEqual(resolveDraggedCardIds('c4', ['c1', 'c2'], handIds), ['c4']);
  assert.deepEqual(resolveDraggedCardIds('c1', [], handIds), ['c1']);
});

test('resolveHandDropTarget prioritizes specific meld > discard > my_melds > hand_rank', () => {
  assert.deepEqual(
    resolveHandDropTarget(
      [{ dropZone: 'my-melds' }, { meldId: 'm_8' }],
      true
    ),
    { kind: 'meld', meldId: 'm_8' }
  );
  assert.deepEqual(
    resolveHandDropTarget(
      [{ dropZone: 'my-melds' }, { dropZone: 'discard' }],
      true
    ),
    { kind: 'discard' }
  );
  assert.deepEqual(
    resolveHandDropTarget([{ dropZone: 'my-melds' }], false),
    { kind: 'my_melds' }
  );
  assert.deepEqual(
    resolveHandDropTarget([{ handDropRank: 'Q' }], false),
    null
  );
  assert.deepEqual(
    resolveHandDropTarget([{ handDropRank: 'Q' }], true),
    { kind: 'hand_rank', rank: 'Q' }
  );
});

test('evaluateHandDropTarget validates discard, meld extend, and forgiving auto-extend on my_melds', () => {
  const meld8Open = makeMeld('m_8_open', '8', 4);
  const meld8Done = makeMeld('m_8_done', '8', 7);
  const c8 = makeCard('h1', '8', 'hearts');
  const c3 = makeCard('h3', '3', 'clubs');

  // Discard allows 1 card normally, blocks last card in Foot
  assert.equal(
    evaluateHandDropTarget({
      target: { kind: 'discard' },
      draggedCards: [c8],
      teamMelds: [meld8Open],
      humanHasOpened: true,
      inFoot: false,
      activeHandCount: 1,
    }).allowed,
    true
  );
  assert.equal(
    evaluateHandDropTarget({
      target: { kind: 'discard' },
      draggedCards: [c8],
      teamMelds: [meld8Open],
      humanHasOpened: true,
      inFoot: true,
      activeHandCount: 1,
    }).allowed,
    false
  );

  // Dropping 1 matching 8 onto my_melds board auto-targets the in-progress 8s meld
  const autoExt = evaluateHandDropTarget({
    target: { kind: 'my_melds' },
    draggedCards: [c8],
    teamMelds: [meld8Done, meld8Open],
    humanHasOpened: true,
    inFoot: false,
    activeHandCount: 6,
  });
  assert.equal(autoExt.allowed, true);
  assert.equal(autoExt.autoExtendMeldId, 'm_8_open');

  // 3s can never be melded
  assert.equal(
    evaluateHandDropTarget({
      target: { kind: 'my_melds' },
      draggedCards: [c3, makeCard('h3b', '3', 'spades'), makeCard('h3c', '3', 'hearts')],
      teamMelds: [],
      humanHasOpened: true,
      inFoot: false,
      activeHandCount: 6,
    }).allowed,
    false
  );
});
