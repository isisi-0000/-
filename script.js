  const INITIAL_BOARD = [
    [ {type:'R', owner:'p2', promoted:false}, {type:'B', owner:'p2', promoted:false}, {type:'S', owner:'p2', promoted:false}, {type:'G', owner:'p2', promoted:false}, {type:'K', owner:'p2', promoted:false} ],
    [ null, null, null, null, {type:'P', owner:'p2', promoted:false} ],
    [ null, null, null, null, null ],
    [ {type:'P', owner:'p1', promoted:false}, null, null, null, null ],
    [ {type:'K', owner:'p1', promoted:false}, {type:'G', owner:'p1', promoted:false}, {type:'S', owner:'p1', promoted:false}, {type:'B', owner:'p1', promoted:false}, {type:'R', owner:'p1', promoted:false} ]
  ];

  const PIECE_NAMES = {
    K: { base: '王', promoted: '王' },
    G: { base: '金', promoted: '金' },
    S: { base: '銀', promoted: '全' },
    B: { base: '角', promoted: '馬' },
    R: { base: '飛', promoted: '龍' },
    P: { base: '歩', promoted: 'と' }
  };

  let boardState = [];
  let currentTurn = 'p1';
  let selectedCell = null;
  let selectedHandPiece = null;
  let validTargets = [];

  let playerAbilities = { p1: { type: null, used: false }, p2: { type: null, used: false } };
  let activeAbilityMode = false;
  let pendingKingMove = false;

  let pendingCaptureMove = null;
  let pendingPromoteMove = null;

  let hands = { p1: [], p2: [] };

  function startGame() {
    const p1Ability = document.querySelector('input[name="p1-ability"]:checked').value;
    const p2Ability = document.querySelector('input[name="p2-ability"]:checked').value;

    playerAbilities.p1 = { type: p1Ability, used: false };
    playerAbilities.p2 = { type: p2Ability, used: false };

    boardState = JSON.parse(JSON.stringify(INITIAL_BOARD));
    hands = { p1: [], p2: [] };
    currentTurn = 'p1';

    document.getElementById('select-screen').classList.remove('active');
    document.getElementById('game-screen').classList.add('active');

    updateUI();
  }

  function updateUI() {
    renderBoard();
    renderHands();
    updateStatus();
  }

  function updateStatus() {
    const turnText = currentTurn === 'p1' ? 'P1 (青チーム)' : 'P2 (赤チーム)';
    document.getElementById('turn-display').innerText = `${turnText} のばん`;

    ['p1', 'p2'].forEach(p => {
      const btn = document.getElementById(`${p}-ability-btn`);
      const info = playerAbilities[p];
      let name = getAbilityName(info.type);
      const isMyTurn = currentTurn === p;

      btn.className = 'btn-ability';

      if (info.type === 'GOLD') {
        btn.classList.add('passive');
        if (info.used) {
          btn.classList.add('used');
          btn.innerHTML = `🛡️ ${name}<br><small>❌つかいきった</small>`;
        } else {
          btn.innerHTML = `🛡️ ${name}<br><small>自動ガードON</small>`;
        }
        btn.disabled = true;

      } else if (info.used) {
        btn.classList.add('used');
        btn.innerHTML = `${name}<br><small>❌使用ずみ</small>`;
        btn.disabled = true;

      } else if (activeAbilityMode && isMyTurn) {
        btn.classList.add('active');
        btn.innerHTML = `✨ ${name}<br><small>発動中！(やめる)</small>`;
        btn.disabled = false;

      } else if (isMyTurn && !pendingKingMove) {
        btn.classList.add('ready');
        btn.innerHTML = `⚡ ${name}<br><small>つかえる！</small>`;
        btn.disabled = false;

      } else {
        btn.innerHTML = `${name}<br><small>(あいての番)</small>`;
        btn.disabled = true;
      }
    });
  }

  function getAbilityName(type) {
    switch(type) {
      case 'PAWN': return '歩[きゅうしゅう]';
      case 'SILVER': return '銀[たいひ]';
      case 'GOLD': return '金[けっかい]';
      case 'ROOK_BISHOP': return '角飛[れんどう]';
      default: return '';
    }
  }

  function renderBoard() {
    const boardEl = document.getElementById('board');
    boardEl.innerHTML = '';

    for (let r = 0; r < 5; r++) {
      for (let c = 0; c < 5; c++) {
        const cell = document.createElement('div');
        cell.className = 'cell';

        if (selectedCell && selectedCell.r === r && selectedCell.c === c) {
          cell.classList.add('selected');
        }

        if (validTargets.some(t => t.r === r && t.c === c)) {
          cell.classList.add('target');
        }

        const p = boardState[r][c];
        if (p) {
          const pEl = document.createElement('div');
          pEl.className = `piece ${p.owner} ${p.promoted ? 'promoted' : ''}`;

          const pieceName = p.promoted ? PIECE_NAMES[p.type].promoted : PIECE_NAMES[p.type].base;
          pEl.innerText = pieceName;

          cell.appendChild(pEl);
        }

        cell.onclick = () => handleCellClick(r, c);
        boardEl.appendChild(cell);
      }
    }
  }

  function renderHands() {
    ['p1', 'p2'].forEach(p => {
      const handEl = document.getElementById(`${p}-hand`);
      handEl.innerHTML = `<span class="hand-label">持ち駒:</span>`;

      hands[p].forEach((type, idx) => {
        const hp = document.createElement('div');
        hp.className = `hand-piece ${p}`;
        hp.innerText = PIECE_NAMES[type].base;
        hp.onclick = (e) => {
          e.stopPropagation();
          handleHandClick(p, idx);
        };
        handEl.appendChild(hp);
      });
    });
  }

  function logMsg(msg) {
    document.getElementById('msg-box').innerText = msg;
  }

  function handleCellClick(r, c) {
    const piece = boardState[r][c];

    // 王将連続移動モード
    if (pendingKingMove) {
      if (validTargets.some(t => t.r === r && t.c === c)) {
        executeMove(selectedCell.r, selectedCell.c, r, c);
        pendingKingMove = false;
        checkPromotionOrFinish(selectedCell.r, selectedCell.c, r, c);
      } else {
        logMsg("王様を1マス動かしてね！");
      }
      return;
    }

    // 移動実行（選択中のマスへ）
    if (selectedCell && validTargets.some(t => t.r === r && t.c === c)) {
      const targetPiece = boardState[r][c];
      const defender = currentTurn === 'p1' ? 'p2' : 'p1';

      if (targetPiece && targetPiece.owner === defender &&
          playerAbilities[defender].type === 'GOLD' && !playerAbilities[defender].used &&
          isAdjacentToGold(r, c, defender)) {

        pendingCaptureMove = { fromR: selectedCell.r, fromC: selectedCell.c, toR: r, toC: c, defender: defender };
        showBarrierModal(defender, targetPiece.type);
        return;
      }

      completeMove(selectedCell.r, selectedCell.c, r, c);
      return;
    }

    // 持ち駒打込み
    if (selectedHandPiece && validTargets.some(t => t.r === r && t.c === c)) {
      boardState[r][c] = { type: selectedHandPiece.type, owner: currentTurn, promoted: false };
      hands[currentTurn].splice(selectedHandPiece.idx, 1);
      selectedHandPiece = null;
      validTargets = [];
      finishTurn();
      return;
    }

    // 自分の駒を選択
    if (piece && piece.owner === currentTurn) {
      selectedCell = { r, c };
      selectedHandPiece = null;

      if (activeAbilityMode) {
        validTargets = getAbilityMoves(r, c, piece, playerAbilities[currentTurn].type);
      } else {
        validTargets = getStandardMoves(r, c, piece, currentTurn);
      }
      const pName = piece.promoted ? PIECE_NAMES[piece.type].promoted : PIECE_NAMES[piece.type].base;
      logMsg(`「${pName}」をえらんだよ。どこにうごかす？`);
      updateUI();
      return;
    }

    selectedCell = null;
    selectedHandPiece = null;
    validTargets = [];
    updateUI();
  }

  /* --- 持ち駒選択＆打込み（二歩・行き場のない歩チェック） --- */
  function handleHandClick(owner, idx) {
    if (owner !== currentTurn || pendingKingMove) return;

    selectedCell = null;
    const pieceType = hands[owner][idx];
    selectedHandPiece = { owner, idx, type: pieceType };

    validTargets = [];

    // 二歩チェック：すでに自分の「成っていない歩」が存在する列を特定
    const columnsWithPawn = new Set();
    if (pieceType === 'P') {
      for (let c = 0; c < 5; c++) {
        for (let r = 0; r < 5; r++) {
          const p = boardState[r][c];
          if (p && p.type === 'P' && !p.promoted && p.owner === owner) {
            columnsWithPawn.add(c);
            break;
          }
        }
      }
    }

    // 1番奥の段の定義（P1は上端0、P2は下端4）
    const pawnLastRow = owner === 'p1' ? 0 : 4;

    for (let r = 0; r < 5; r++) {
      for (let c = 0; c < 5; c++) {
        if (boardState[r][c]) continue;

        if (pieceType === 'P') {
          if (r === pawnLastRow) continue; // 行き場のない歩の禁止
          if (columnsWithPawn.has(c)) continue; // 二歩の禁止
        }

        validTargets.push({ r, c });
      }
    }

    if (validTargets.length === 0) {
      logMsg(`「${PIECE_NAMES[pieceType].base}」をおける場所がありません！`);
    } else {
      logMsg(`持ち駒「${PIECE_NAMES[pieceType].base}」をおく場所をえらんでね。`);
    }

    updateUI();
  }

  /* --- バリア処理 --- */
  function showBarrierModal(defender, pieceType) {
    document.getElementById('barrier-text').innerHTML =
      `【${defender.toUpperCase()}】のコマが攻撃されました！<br>金のけっかいを使ってガードしますか？`;
    document.getElementById('barrier-modal').classList.add('active');
  }

  function resolveBarrierChoice(useBarrier) {
    document.getElementById('barrier-modal').classList.remove('active');
    const { fromR, fromC, toR, toC, defender } = pendingCaptureMove;

    if (useBarrier) {
      playerAbilities[defender].used = true;

      const dr = Math.sign(toR - fromR);
      const dc = Math.sign(toC - fromC);
      const stopR = toR - dr;
      const stopC = toC - dc;

      if (stopR === fromR && stopC === fromC) {
        logMsg("🛡️ 金のけっかい発動！ 相手の攻撃をガードしました。");
      } else {
        executeMove(fromR, fromC, stopR, stopC);
        logMsg("🛡️ 金のけっかい発動！ 1手前でブロックしました。");
      }

      if (activeAbilityMode) {
        playerAbilities[currentTurn].used = true;
        activeAbilityMode = false;
      }
      pendingCaptureMove = null;
      finishTurn();
    } else {
      pendingCaptureMove = null;
      completeMove(fromR, fromC, toR, toC);
    }
  }

  /* --- 移動完了 & 成り判定 --- */
  function completeMove(fromR, fromC, toR, toC) {
    executeMove(fromR, fromC, toR, toC);
    checkPromotionOrFinish(fromR, fromC, toR, toC);
  }

  function checkPromotionOrFinish(fromR, fromC, toR, toC) {
    const piece = boardState[toR][toC];
    const canPromote = ['P', 'S', 'B', 'R'].includes(piece.type);
    const isGoalRow = (currentTurn === 'p1' && toR === 0) || (currentTurn === 'p2' && toR === 4);

    if (piece && canPromote && !piece.promoted && isGoalRow) {
      pendingPromoteMove = { r: toR, c: toC };
      showPromoteModal(piece.type);
      return;
    }

    postMoveRoutine();
  }

  function showPromoteModal(pieceType) {
    const baseName = PIECE_NAMES[pieceType].base;
    const promotedName = PIECE_NAMES[pieceType].promoted;
    document.getElementById('promote-text').innerHTML =
      `「${baseName}」がいちばん奥に着きました！<br><b>「${promotedName}」</b>にパワーアップ（成る）しますか？`;
    document.getElementById('promote-modal').classList.add('active');
  }

  function resolvePromoteChoice(doPromote) {
    document.getElementById('promote-modal').classList.remove('active');

    if (doPromote && pendingPromoteMove) {
      const { r, c } = pendingPromoteMove;
      if (boardState[r][c]) {
        boardState[r][c].promoted = true;
        logMsg(`✨ パワーアップ！「${PIECE_NAMES[boardState[r][c].type].promoted}」に成りました！`);
      }
    }
    pendingPromoteMove = null;
    postMoveRoutine();
  }

  function postMoveRoutine() {
    let isAbilityTriggered = activeAbilityMode;
    if (activeAbilityMode) {
      playerAbilities[currentTurn].used = true;
      activeAbilityMode = false;
    }

    if (playerAbilities[currentTurn].type === 'ROOK_BISHOP' && isAbilityTriggered && !pendingKingMove) {
      const kPos = findKing(currentTurn);
      if (kPos) {
        selectedCell = kPos;
        validTargets = getStandardMoves(kPos.r, kPos.c, boardState[kPos.r][kPos.c], currentTurn);
        pendingKingMove = true;
        logMsg("✨ れんどう発動！ つづけて王様を1マス動かしてね。");
        updateUI();
        return;
      }
    }

    finishTurn();
  }

  function triggerAbility(owner) {
    if (owner !== currentTurn || playerAbilities[owner].used) return;

    const type = playerAbilities[owner].type;

    if (type === 'SILVER') {
      let silverPos = null;
      for (let r=0; r<5; r++) {
        for (let c=0; c<5; c++) {
          if (boardState[r][c]?.type === 'S' && boardState[r][c]?.owner === owner) {
            silverPos = {r, c};
          }
        }
      }
      if (silverPos) {
        const backDir = owner === 'p1' ? 1 : -1;
        const targetR = silverPos.r + backDir;
        if (targetR >= 0 && targetR < 5 && !boardState[targetR][silverPos.c]) {
          boardState[targetR][silverPos.c] = boardState[silverPos.r][silverPos.c];
          boardState[silverPos.r][silverPos.c] = null;
          playerAbilities[owner].used = true;
          logMsg("💨 銀のたいひ発動！ 1マス下がったよ。（もう一度行動できます）");
          updateUI();
          return;
        } else {
          logMsg("後ろに空きマスがないので使えません！");
          return;
        }
      }
    }

    activeAbilityMode = !activeAbilityMode;
    selectedCell = null;
    validTargets = [];
    logMsg(activeAbilityMode ? `✨ すぺしゃるモードON！ コマをえらんでね。` : "のうりょくをキャンセルしたよ。");
    updateUI();
  }

  function executeMove(fromR, fromC, toR, toC) {
    const targetPiece = boardState[toR][toC];

    if (targetPiece) {
      hands[currentTurn].push(targetPiece.type);
    }

    boardState[toR][toC] = boardState[fromR][fromC];
    boardState[fromR][fromC] = null;
  }

  function finishTurn() {
    let p1King = findKing('p1');
    let p2King = findKing('p2');
    if (!p1King) { alert("🎉 P2 (赤チーム) のかち！"); resetGame(); return; }
    if (!p2King) { alert("🎉 P1 (青チーム) のかち！"); resetGame(); return; }

    selectedCell = null;
    selectedHandPiece = null;
    validTargets = [];
    pendingKingMove = false;
    pendingCaptureMove = null;
    pendingPromoteMove = null;

    currentTurn = currentTurn === 'p1' ? 'p2' : 'p1';
    activeAbilityMode = false;

    const turnText = currentTurn === 'p1' ? 'P1 (青チーム)' : 'P2 (赤チーム)';
    logMsg(`じゅんばんがかわったよ。 ${turnText} のばん！`);
    updateUI();
  }

  function resetGame() {
    document.getElementById('select-screen').classList.add('active');
    document.getElementById('game-screen').classList.remove('active');
  }

  function findKing(owner) {
    for (let r=0; r<5; r++) {
      for (let c=0; c<5; c++) {
        if (boardState[r][c]?.type === 'K' && boardState[r][c]?.owner === owner) return {r, c};
      }
    }
    return null;
  }

  function isAdjacentToGold(tr, tc, goldOwner) {
    for (let dr = -1; dr <= 1; dr++) {
      for (let dc = -1; dc <= 1; dc++) {
        if (dr === 0 && dc === 0) continue;
        const gr = tr + dr;
        const gc = tc + dc;
        if (gr >= 0 && gr < 5 && gc >= 0 && gc < 5) {
          const p = boardState[gr][gc];
          if (p && p.type === 'G' && p.owner === goldOwner) return true;
        }
      }
    }
    return false;
  }

  function getStandardMoves(r, c, piece, owner) {
    let moves = [];
    const dir = owner === 'p1' ? -1 : 1;
    const type = piece.type;
    const promoted = piece.promoted;

    const addMove = (tr, tc) => {
      if (tr < 0 || tr >= 5 || tc < 0 || tc >= 5) return;
      const target = boardState[tr][tc];
      if (!target || target.owner !== owner) {
        moves.push({ r: tr, c: tc });
      }
    };

    const addRayMoves = (directions) => {
      directions.forEach(([dr, dc]) => {
        let tr = r + dr;
        let tc = c + dc;
        while (tr >= 0 && tr < 5 && tc >= 0 && tc < 5) {
          const target = boardState[tr][tc];
          if (!target) {
            moves.push({ r: tr, c: tc });
          } else {
            if (target.owner !== owner) moves.push({ r: tr, c: tc });
            break;
          }
          tr += dr;
          tc += dc;
        }
      });
    };

    if (promoted && (type === 'P' || type === 'S')) {
      [ [dir,-1],[dir,0],[dir,1],[0,-1],[0,1],[-dir,0] ].forEach(([dr,dc]) => addMove(r+dr, c+dc));
      return moves;
    }

    if (promoted && type === 'B') {
      addRayMoves([[-1,-1],[-1,1],[1,-1],[1,1]]);
      [[-1,0],[1,0],[0,-1],[0,1]].forEach(([dr,dc]) => addMove(r+dr, c+dc));
      return moves;
    }

    if (promoted && type === 'R') {
      addRayMoves([[-1,0],[1,0],[0,-1],[0,1]]);
      [[-1,-1],[-1,1],[1,-1],[1,1]].forEach(([dr,dc]) => addMove(r+dr, c+dc));
      return moves;
    }

    switch (type) {
      case 'P': addMove(r + dir, c); break;
      case 'K': [[-1,-1],[-1,0],[-1,1],[0,-1],[0,1],[1,-1],[1,0],[1,1]].forEach(([dr,dc]) => addMove(r+dr, c+dc)); break;
      case 'G': [[dir,-1],[dir,0],[dir,1],[0,-1],[0,1],[-dir,0]].forEach(([dr,dc]) => addMove(r+dr, c+dc)); break;
      case 'S': [[dir,-1],[dir,0],[dir,1],[-dir,-1],[-dir,1]].forEach(([dr,dc]) => addMove(r+dr, c+dc)); break;
      case 'B': addRayMoves([[-1,-1],[-1,1],[1,-1],[1,1]]); break;
      case 'R': addRayMoves([[-1,0],[1,0],[0,-1],[0,1]]); break;
    }
    return moves;
  }

  function getAbilityMoves(r, c, piece, abilityType) {
    const owner = piece.owner;
    const dir = owner === 'p1' ? -1 : 1;

    if (abilityType === 'PAWN' && piece.type === 'P' && !piece.promoted) {
      let moves = [];
      const targets = [
        { r: r + dir * 2, c: c },
        { r: r + dir, c: c - 1 },
        { r: r + dir, c: c + 1 }
      ];
      targets.forEach(t => {
        if (t.r >= 0 && t.r < 5 && t.c >= 0 && t.c < 5) {
          if (!boardState[t.r][t.c]) moves.push(t);
        }
      });
      return moves.length > 0 ? moves : getStandardMoves(r, c, piece, owner);
    }

    return getStandardMoves(r, c, piece, owner);
  }
