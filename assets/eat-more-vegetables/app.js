(() => {
  'use strict';

  const DATA = window.VEGGIE_DATA;
  if (!DATA || !Array.isArray(DATA.sentences) || DATA.sentences.length !== 100) {
    document.getElementById('sentenceEn').textContent = '教材載入失敗，請重新整理頁面。';
    return;
  }
  const sentences = DATA.sentences;
  const groups = DATA.groups;
  // Works from both the site root and eng/ without hard-coding the page depth.
  const BASE = new URL('../assets/eat-more-vegetables/', location.href).href;
  // The sentence IDs were re-curated; do not attach old scores to new utterances.
  const STORAGE_KEY = 'veggie-voice-quest-v2';
  const $ = id => document.getElementById(id);
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const refAudio = new Audio();
  refAudio.preload = 'auto';
  const referenceCache = new Map();
  const canOpus = refAudio.canPlayType('audio/webm; codecs="opus"') !== '';
  let saved = loadSaved();
  let currentIndex = clamp(Number(saved.last) || 0, 0, 99);
  let activeGroup = sentences[currentIndex].group;
  let recordingState = 'idle';
  let mediaRecorder = null;
  let mediaStream = null;
  let micContext = null;
  let analyser = null;
  let waveFrame = 0;
  let timerInterval = 0;
  let countdownTimers = [];
  let recordStart = 0;
  let recordMax = 15000;
  let prepStartedAt = 0;
  let lastLoud = 0;
  let chunks = [];
  let attemptUrl = '';
  let recognition = null;
  let recognized = '';
  let sessionId = 0;
  let toastTimer = 0;

  function loadSaved() {
    try {
      const value = JSON.parse(localStorage.getItem(STORAGE_KEY) || '{}');
      return { last: value.last || 0, progress: value.progress || {} };
    } catch { return { last: 0, progress: {} }; }
  }
  function persist() {
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(saved)); } catch { /* Private mode: practice still works. */ }
  }
  function starsFor(score) { return score >= 90 ? 3 : score >= 80 ? 2 : score >= 60 ? 1 : 0; }
  function rowProgress(id) { return saved.progress[id] || { best: 0, attempts: 0 }; }
  function audioURL(row) { return BASE + row.audio[canOpus ? 'opus' : 'm4a']; }
  function escapeHTML(text) {
    return String(text).replace(/[&<>'"]/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', "'": '&#39;', '"': '&quot;' })[char]);
  }
  function toast(message, ms = 3200) {
    clearTimeout(toastTimer);
    $('toast').textContent = message;
    $('toast').classList.add('show');
    toastTimer = setTimeout(() => $('toast').classList.remove('show'), ms);
  }
  function setStep(number) {
    [1, 2, 3].forEach(i => {
      $('step' + i).classList.toggle('active', i === number);
      $('step' + i).classList.toggle('done', i < number);
    });
  }

  function renderLevels() {
    $('levelList').innerHTML = groups.map(group => {
      const rows = sentences.filter(s => s.group === group.id);
      const done = rows.filter(s => rowProgress(s.id).best >= 60).length;
      const best = Math.max(0, ...rows.map(s => rowProgress(s.id).best || 0));
      return `<button class="level-btn ${group.id === activeGroup ? 'active' : ''}" data-group="${group.id}" aria-label="第 ${group.id} 關 ${group.zh}，完成 ${done} 句"><span class="level-emoji">${group.emoji}</span><span class="level-name"><strong>${String(group.id).padStart(2, '0')}. ${group.zh}</strong><small>${done} / ${rows.length} 完成</small></span><span class="level-score">${best ? best + '分' : ''}</span></button>`;
    }).join('');
    document.querySelectorAll('[data-group]').forEach(button => button.addEventListener('click', () => {
      const group = Number(button.dataset.group);
      const rows = sentences.map((s, i) => ({ ...s, index: i })).filter(s => s.group === group);
      const next = rows.find(s => rowProgress(s.id).best < 60) || rows[0];
      setSentence(next.index);
      if (innerWidth < 701) document.querySelector('.practice').scrollIntoView({ behavior: reducedMotion ? 'auto' : 'smooth', block: 'start' });
    }));
  }

  function renderStats() {
    const values = sentences.map(s => rowProgress(s.id));
    const done = values.filter(p => p.best >= 60).length;
    const stars = values.reduce((sum, p) => sum + starsFor(p.best || 0), 0);
    $('doneCount').textContent = done;
    $('starCount').textContent = (stars ? '★ ' : '☆ ') + stars;
    $('progressLabel').textContent = `${done} / 100`;
    $('overallBar').style.width = done + '%';
  }

  function highlightedText(row) {
    const text = escapeHTML(row.text);
    if (!row.focus) return text;
    const safeFocus = escapeHTML(row.focus).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    return text.replace(new RegExp(`(${safeFocus})`, 'i'), '<span class="focus-word">$1</span>');
  }

  function setSentence(index) {
    if (recordingState !== 'idle' && recordingState !== 'result') cancelRecording();
    refAudio.pause();
    refAudio.removeAttribute('src');
    clearAttempt();
    currentIndex = clamp(index, 0, sentences.length - 1);
    const row = sentences[currentIndex];
    activeGroup = row.group;
    saved.last = currentIndex;
    persist();
    const group = groups.find(g => g.id === row.group);
    $('groupEmoji').textContent = group.emoji;
    $('groupName').textContent = group.zh;
    $('sentenceNumber').textContent = row.id;
    if ($('jumpNumber')) $('jumpNumber').value = row.id;
    $('sentenceEn').innerHTML = highlightedText(row);
    $('sentenceZh').textContent = row.zh;
    $('sentenceZh').hidden = true;
    $('zhToggle').textContent = '顯示中文意思';
    $('zhToggle').setAttribute('aria-expanded', 'false');
    $('focusTag').textContent = row.focus ? `Focus · ${row.focus}` : `Echo #${String(row.id).padStart(3, '0')}`;
    $('sourceLink').href = `${DATA.source}&t=${Math.max(0, Math.floor(row.source.start))}s`;
    $('result').hidden = true;
    $('recordZone').hidden = false;
    $('recordTitle').textContent = '換你當小老師！';
    $('recordHint').textContent = '按下麥克風，模仿剛才的聲音。說完再按一次停止。';
    $('coachMascot').textContent = group.emoji;
    $('coachText').innerHTML = `<strong>${group.zh}教練說：</strong>不需要大聲喊，清楚、自然就很棒！`;
    $('listenHint').textContent = rowProgress(row.id).best ? `最佳紀錄 ${rowProgress(row.id).best} 分 · 再挑戰更高分！` : '先聽 1–2 次，注意粗體字';
    resetPlayButton();
    resetRecordButton();
    setStep(1);
    renderLevels();
    renderStats();
    renderMap();
  }

  function resetPlayButton() {
    $('playReference').classList.remove('playing');
    $('playIcon').textContent = '▶';
    $('playLabel').textContent = '聽老師說';
  }
  function playReference(rate = 1) {
    if (recordingState === 'recording' || recordingState === 'countdown') cancelRecording();
    const row = sentences[currentIndex];
    if (!refAudio.src || !refAudio.src.endsWith(row.audio[canOpus ? 'opus' : 'm4a'])) refAudio.src = audioURL(row);
    refAudio.playbackRate = rate;
    refAudio.currentTime = 0;
    refAudio.play().then(() => {
      $('playReference').classList.add('playing');
      $('playIcon').textContent = rate < 1 ? '🐢' : '🔊';
      $('playLabel').textContent = rate < 1 ? '慢速播放中' : '老師示範中';
      setStep(1);
      getReferenceBlob(row).catch(() => {}); // Warm the same local clip for faster scoring.
    }).catch(() => toast('原音還在載入，請稍等一下再按播放。'));
  }
  refAudio.addEventListener('ended', () => { resetPlayButton(); setStep(2); });
  refAudio.addEventListener('error', () => { resetPlayButton(); toast('音檔載入失敗，請確認網路或重新整理。'); });

  async function getReferenceBlob(row) {
    if (referenceCache.has(row.id)) return referenceCache.get(row.id);
    const promise = fetch(audioURL(row)).then(response => {
      if (!response.ok) throw new Error('原音下載失敗，請確認網路連線。');
      return response.blob();
    });
    referenceCache.set(row.id, promise);
    try { return await promise; }
    catch (error) {
      referenceCache.delete(row.id);
      if (location.protocol === 'file:') throw new Error('直接開啟檔案時瀏覽器會限制音訊分析，請用 GitHub Pages 或本地 HTTP 伺服器開啟。');
      throw error;
    }
  }

  function resetRecordButton() {
    recordingState = $('result').hidden ? 'idle' : 'result';
    $('recordBtn').disabled = false;
    $('recordBtn').classList.remove('recording');
    $('recordBtnText').textContent = '開始跟讀';
    $('recordTimer').hidden = true;
    $('recordTimer').textContent = '0.0s';
    $('recordZone').classList.remove('recording');
    $('countdown').textContent = '';
  }

  function chooseMime() {
    return ['audio/webm;codecs=opus', 'audio/webm', 'audio/ogg;codecs=opus', 'audio/mp4']
      .find(type => MediaRecorder.isTypeSupported(type)) || '';
  }

  async function startRecording() {
    if (!navigator.mediaDevices?.getUserMedia || !window.MediaRecorder) {
      toast('這個瀏覽器無法錄音。請用 Chrome／Edge，並從 HTTPS 或 localhost 開啟。', 5000);
      return;
    }
    const thisSession = ++sessionId;
    const row = sentences[currentIndex];
    refAudio.pause(); resetPlayButton();
    clearAttempt();
    $('result').hidden = true;
    recordingState = 'preparing';
    prepStartedAt = performance.now();
    $('recordBtn').disabled = false;
    $('recordBtnText').textContent = '取消準備';
    $('recordTitle').textContent = '準備麥克風…';
    $('recordHint').textContent = '請允許麥克風權限；若沒有回應，可以取消再試。';
    recognized = '';
    try {
      const microphonePromise = navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true }, video: false
      });
      microphonePromise.then(stream => {
        if (thisSession !== sessionId) stream.getTracks().forEach(track => track.stop());
      }).catch(() => {});
      let permissionTimeout;
      try {
        mediaStream = await Promise.race([
          microphonePromise,
          new Promise((_, reject) => {
            permissionTimeout = setTimeout(() => reject(new Error('麥克風沒有回應，請檢查瀏覽器權限或改用 Chrome／Edge。')), 12000);
          })
        ]);
      } finally { clearTimeout(permissionTimeout); }
      if (thisSession !== sessionId) { mediaStream.getTracks().forEach(t => t.stop()); return; }
      micContext = new (window.AudioContext || window.webkitAudioContext)();
      await micContext.resume();
      const source = micContext.createMediaStreamSource(mediaStream);
      analyser = micContext.createAnalyser();
      analyser.fftSize = 1024;
      analyser.smoothingTimeConstant = .72;
      source.connect(analyser);
      chunks = [];
      const mimeType = chooseMime();
      mediaRecorder = new MediaRecorder(mediaStream, mimeType ? { mimeType, audioBitsPerSecond: 96000 } : undefined);
      mediaRecorder.addEventListener('dataavailable', event => { if (event.data.size) chunks.push(event.data); });
      mediaRecorder.addEventListener('stop', () => finalizeRecording(thisSession, row));
      recordingState = 'countdown';
      $('recordBtn').disabled = false;
      $('recordBtn').classList.add('recording');
      $('recordBtnText').textContent = '取消';
      $('recordZone').classList.add('recording');
      $('recordTitle').textContent = '準備好你的聲音…';
      $('recordHint').textContent = '看著句子，倒數後開始模仿。';
      drawWave(thisSession);
      getReferenceBlob(row).catch(() => {});
      for (const value of ['3', '2', '1']) {
        await countdownValue(value, 520, thisSession);
        if (thisSession !== sessionId) return;
      }
      $('countdown').textContent = 'GO!';
      mediaRecorder.start(200);
      startSpeechRecognition();
      recordStart = performance.now();
      lastLoud = recordStart;
      recordMax = clamp(row.duration * 2200 + 2200, 5500, 18000);
      recordingState = 'recording';
      $('recordBtnText').textContent = '說完停止';
      $('recordTimer').hidden = false;
      $('recordTitle').textContent = '正在聽你說…';
      $('recordHint').textContent = `自然說完整句，最多 ${Math.round(recordMax / 1000)} 秒；安靜 2.5 秒會自動停止。`;
      timerInterval = setInterval(() => {
        const elapsed = performance.now() - recordStart;
        $('recordTimer').textContent = (elapsed / 1000).toFixed(1) + 's';
        if (elapsed >= recordMax) stopRecording();
      }, 100);
      setTimeout(() => { if (thisSession === sessionId) $('countdown').textContent = ''; }, 400);
      setStep(2);
    } catch (error) {
      if (thisSession !== sessionId) return;
      sessionId++; // A late microphone resolution must not revive a timed-out session.
      cleanupMedia();
      recordingState = 'idle';
      resetRecordButton();
      const denied = error?.name === 'NotAllowedError' || error?.name === 'SecurityError';
      toast(denied ? '需要先允許麥克風權限，才能幫你的跟讀打分數。' : (error.message || '麥克風啟動失敗，請再試一次。'), 5000);
    }
  }

  function countdownValue(value, delay, thisSession) {
    return new Promise((resolve, reject) => {
      if (thisSession !== sessionId) return reject(new Error('cancelled'));
      $('countdown').textContent = value;
      const id = setTimeout(resolve, delay);
      countdownTimers.push(id);
    });
  }

  function drawWave(thisSession) {
    if (!analyser || thisSession !== sessionId) return;
    const canvas = $('liveWave');
    const ratio = Math.min(2, devicePixelRatio || 1);
    const width = canvas.clientWidth || 500, height = 54;
    if (canvas.width !== width * ratio) { canvas.width = width * ratio; canvas.height = height * ratio; }
    const ctx = canvas.getContext('2d');
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    const values = new Uint8Array(analyser.fftSize);
    analyser.getByteTimeDomainData(values);
    let sum = 0;
    for (let i = 0; i < values.length; i++) { const v = (values[i] - 128) / 128; sum += v * v; }
    const rms = Math.sqrt(sum / values.length);
    if (recordingState === 'recording') {
      if (rms > .014) lastLoud = performance.now();
      if (performance.now() - recordStart > 2500 && performance.now() - lastLoud > 2500) stopRecording();
    }
    ctx.clearRect(0, 0, width, height);
    ctx.strokeStyle = recordingState === 'recording' ? '#ff7e74' : '#9aaa91';
    ctx.lineWidth = 2.5; ctx.lineCap = 'round'; ctx.beginPath();
    for (let i = 0; i < values.length; i += 4) {
      const x = i / (values.length - 1) * width;
      const y = height / 2 + (values[i] - 128) / 128 * height * .85;
      if (!i) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    }
    ctx.stroke();
    waveFrame = requestAnimationFrame(() => drawWave(thisSession));
  }

  function startSpeechRecognition() {
    const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SR) return;
    try {
      recognition = new SR();
      recognition.lang = 'en-US';
      recognition.continuous = true;
      recognition.interimResults = true;
      recognition.maxAlternatives = 1;
      recognition.onresult = event => {
        recognized = Array.from(event.results).map(result => result[0].transcript).join(' ').trim();
      };
      recognition.onerror = () => {}; // Acoustic scoring remains fully available.
      recognition.start();
    } catch { recognition = null; }
  }

  function stopRecording() {
    if (recordingState !== 'recording') return;
    recordingState = 'processing';
    clearInterval(timerInterval);
    countdownTimers.forEach(clearTimeout); countdownTimers = [];
    $('recordBtn').disabled = true;
    $('recordBtn').classList.remove('recording');
    $('recordBtnText').textContent = '分析中…';
    $('recordTitle').innerHTML = '<span class="loading-spinner"></span>正在比對你的聲音…';
    $('recordHint').textContent = '正在分析聲譜、音調山路和節奏，通常只要幾秒。';
    $('recordZone').classList.remove('recording');
    try { recognition?.stop(); } catch {}
    if (mediaRecorder?.state !== 'inactive') mediaRecorder.stop();
    else finalizeRecording(sessionId, sentences[currentIndex]);
  }

  function cancelRecording() {
    sessionId++;
    // Let pending countdown promises resolve; their session check exits immediately.
    countdownTimers = [];
    clearInterval(timerInterval);
    try { recognition?.stop(); } catch {}
    cleanupMedia();
    recordingState = 'idle';
    resetRecordButton();
  }

  function cleanupMedia() {
    cancelAnimationFrame(waveFrame);
    try { if (mediaRecorder?.state !== 'inactive') mediaRecorder.stop(); } catch {}
    mediaStream?.getTracks().forEach(track => track.stop());
    if (micContext && micContext.state !== 'closed') micContext.close().catch(() => {});
    mediaStream = null; micContext = null; analyser = null; recognition = null;
  }

  async function finalizeRecording(thisSession, row) {
    if (thisSession !== sessionId) return;
    const blob = new Blob(chunks, { type: mediaRecorder?.mimeType || 'audio/webm' });
    cleanupMedia();
    if (blob.size < 300) {
      recordingState = 'idle';
      resetRecordButton();
      $('recordTitle').textContent = '沒有錄到聲音';
      $('recordHint').textContent = '靠近麥克風，聽到「GO!」後把整句說完，再按停止。';
      toast('沒有錄到聲音，請再試一次。');
      return;
    }
    if (attemptUrl) URL.revokeObjectURL(attemptUrl);
    attemptUrl = URL.createObjectURL(blob);
    try {
      const referenceBlob = await getReferenceBlob(row);
      if (thisSession !== sessionId) return;
      const score = await window.VeggieScorer.scoreAttempt(referenceBlob, blob, row.text, recognized);
      if (thisSession !== sessionId) return;
      showResult(score, thisSession);
    } catch (error) {
      if (thisSession !== sessionId) return;
      console.warn('Scoring failed:', error);
      recordingState = 'idle';
      resetRecordButton();
      $('recordTitle').textContent = '差一點就成功了！';
      $('recordHint').textContent = '調整環境或瀏覽器後，再按一次開始跟讀。';
      toast(error.message || '分析失敗，請再試一次。', 5200);
    }
  }

  function clearAttempt() {
    if (attemptUrl) URL.revokeObjectURL(attemptUrl);
    attemptUrl = '';
    $('attemptPlayback').pause();
    $('attemptPlayback').removeAttribute('src');
    $('attemptPlayback').hidden = true;
    $('reviewAttempt').hidden = true;
    $('recognizedText').hidden = true;
  }

  function showResult(score, thisSession) {
    recordingState = 'result';
    const row = sentences[currentIndex];
    const previous = rowProgress(row.id);
    const best = Math.max(previous.best || 0, score.overall);
    saved.progress[row.id] = { best, attempts: (previous.attempts || 0) + 1, last: score.overall, at: Date.now() };
    persist();
    $('recordZone').hidden = true;
    $('result').hidden = false;
    $('totalScore').textContent = score.overall;
    const color = score.overall >= 80 ? '#b9e768' : score.overall >= 60 ? '#ffd65a' : '#ffb18b';
    $('scoreRing').style.background = `conic-gradient(${color} ${score.overall * 3.6}deg,#e8eddf 0deg)`;
    $('resultMessage').textContent = score.overall >= 90 ? '太像了！蔬菜合唱團為你歡呼！' : score.overall >= 80 ? '好聽又清楚，你是跟讀高手！' : score.overall >= 60 ? '過關！你的小苗長高了！' : '很接近了，再挑戰一次吧！';
    const asrNote = score.textScore === null ? '本次完全以聲音比對。' : `單字輔助分 ${score.textScore} 分。`;
    $('resultSub').textContent = `${score.note}${asrNote}${score.overall > (previous.best || 0) && previous.attempts ? ' 新紀錄！' : ''}`;
    for (const name of ['clarity', 'pitch', 'rhythm']) {
      $(name + 'Score').textContent = score[name];
      $(name + 'Bar').style.width = '0%';
      requestAnimationFrame(() => { $(name + 'Bar').style.width = score[name] + '%'; });
    }
    if (recognized) {
      $('recognizedText').innerHTML = `<strong>瀏覽器輔助聽到：</strong>${escapeHTML(recognized)}<br>辨識可能有誤，請以三項聲音回饋為主。`;
      $('recognizedText').hidden = false;
    }
    $('attemptPlayback').src = attemptUrl;
    $('reviewAttempt').hidden = false;
    $('nextBtn').textContent = currentIndex === 99 ? '回到第一句 ↻' : '下一句出發 →';
    $('coachText').innerHTML = score.pitch < score.rhythm ? '<strong>小秘訣：</strong>把手當成音調山路，邊說邊跟著高低移動。' : '<strong>小秘訣：</strong>注意字的長短與句尾停頓，不用急著說完。';
    drawPitch(score.refCurve, score.attemptCurve);
    setStep(3);
    resetRecordButton();
    recordingState = 'result';
    renderLevels(); renderStats(); renderMap();
    if (score.overall >= 60 && score.overall > (previous.best || 0)) celebrate(score.overall);
    if (innerWidth < 701) $('result').scrollIntoView({ behavior: reducedMotion ? 'auto' : 'smooth', block: 'nearest' });
  }

  function drawPitch(reference, attempt) {
    const canvas = $('pitchChart');
    const width = canvas.clientWidth || 600, height = 100, ratio = Math.min(2, devicePixelRatio || 1);
    canvas.width = width * ratio; canvas.height = height * ratio;
    const ctx = canvas.getContext('2d');
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    ctx.clearRect(0, 0, width, height);
    ctx.strokeStyle = '#e5eadf'; ctx.lineWidth = 1;
    for (let row = 1; row < 4; row++) {
      const y = row * height / 4; ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(width, y); ctx.stroke();
    }
    const line = (values, color, dash) => {
      if (!values?.length) return;
      ctx.strokeStyle = color; ctx.lineWidth = 3; ctx.lineJoin = 'round'; ctx.lineCap = 'round'; ctx.setLineDash(dash); ctx.beginPath();
      values.forEach((value, i) => {
        const x = 6 + i / (values.length - 1) * (width - 12);
        const y = clamp(height * (.5 - value / 3.2), 5, height - 5);
        if (!i) ctx.moveTo(x, y); else ctx.lineTo(x, y);
      });
      ctx.stroke(); ctx.setLineDash([]);
    };
    line(reference, '#173f35', []);
    line(attempt, '#ff9d4d', [6, 3]);
  }

  function celebrate(score) {
    if (reducedMotion) return;
    const stage = $('sentenceStage');
    const icons = ['🥕', '🥦', '🌽', '🍅', '🥬', '⭐'];
    icons.forEach((icon, i) => {
      const element = document.createElement('span');
      element.className = 'veggie-pop'; element.textContent = icon;
      element.style.left = (15 + i * 13) + '%'; element.style.bottom = '5px';
      element.style.animationDelay = (i * .08) + 's';
      stage.appendChild(element); setTimeout(() => element.remove(), 1700);
    });
    if (score < 80) return;
    const canvas = $('confetti'), ctx = canvas.getContext('2d');
    const ratio = Math.min(2, devicePixelRatio || 1);
    canvas.width = innerWidth * ratio; canvas.height = innerHeight * ratio;
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    const colors = ['#b9e768', '#ffd65a', '#ff9d4d', '#69a8e7', '#ff7e74'];
    const particles = Array.from({ length: 85 }, () => ({
      x: innerWidth * (.25 + Math.random() * .5), y: innerHeight * .35,
      vx: (Math.random() - .5) * 12, vy: -5 - Math.random() * 8,
      gravity: .18 + Math.random() * .08, size: 5 + Math.random() * 7,
      color: colors[Math.floor(Math.random() * colors.length)], rotation: Math.random() * 6
    }));
    const started = performance.now();
    function frame(now) {
      ctx.clearRect(0, 0, innerWidth, innerHeight);
      for (const p of particles) {
        p.x += p.vx; p.y += p.vy; p.vy += p.gravity; p.vx *= .99; p.rotation += .12;
        ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.rotation); ctx.fillStyle = p.color;
        ctx.fillRect(-p.size / 2, -p.size / 3, p.size, p.size * .65); ctx.restore();
      }
      if (now - started < 2300) requestAnimationFrame(frame); else ctx.clearRect(0, 0, innerWidth, innerHeight);
    }
    requestAnimationFrame(frame);
  }

  function renderMap() {
    const search = ($('mapSearch').value || '').trim().toLowerCase();
    const filter = $('mapFilter').value;
    const rows = sentences.filter(row => {
      const groupMatch = filter === 'all' || row.group === Number(filter);
      const searchMatch = !search || `${row.text} ${row.zh} ${row.focus}`.toLowerCase().includes(search);
      return groupMatch && searchMatch;
    });
    $('sentenceMap').innerHTML = rows.length ? rows.map(row => {
      const best = rowProgress(row.id).best || 0;
      const stars = starsFor(best);
      return `<button class="map-row ${row.id === currentIndex + 1 ? 'current' : ''}" data-sentence="${row.id - 1}"><span class="num">${String(row.id).padStart(2, '0')}</span><span><span class="map-en">${escapeHTML(row.text)}</span><span class="map-zh">${groups[row.group - 1].emoji} ${escapeHTML(row.zh)}</span></span><span class="map-best">${best ? best + '分' : ''}${stars ? ' ' + '★'.repeat(stars) : ''}</span></button>`;
    }).join('') : '<p>找不到這個句子，換個關鍵字試試。</p>';
    document.querySelectorAll('[data-sentence]').forEach(button => button.addEventListener('click', () => {
      setSentence(Number(button.dataset.sentence));
      $('mapDialog').close();
      document.querySelector('.game-shell').scrollIntoView({ behavior: reducedMotion ? 'auto' : 'smooth', block: 'start' });
    }));
  }

  function openDialog(id) { $(id).showModal(); }
  $('playReference').addEventListener('click', () => playReference(1));
  $('slowReference').addEventListener('click', () => playReference(.75));
  $('recordBtn').addEventListener('click', () => {
    if (recordingState === 'recording') stopRecording();
    else if (recordingState === 'preparing' && performance.now() - prepStartedAt < 450) { /* ignore double-click */ }
    else if (recordingState === 'countdown' || recordingState === 'preparing') cancelRecording();
    else if (recordingState === 'idle' || recordingState === 'result') startRecording();
  });
  $('retryBtn').addEventListener('click', () => { $('result').hidden = true; $('recordZone').hidden = false; resetRecordButton(); setStep(2); startRecording(); });
  $('nextBtn').addEventListener('click', () => setSentence((currentIndex + 1) % 100));
  $('jumpForm')?.addEventListener('submit', event => {
    event.preventDefault();
    const number = Number($('jumpNumber').value);
    if (!Number.isInteger(number) || number < 1 || number > sentences.length) {
      toast(`請輸入 1 到 ${sentences.length} 的題號。`);
      $('jumpNumber').focus();
      return;
    }
    setSentence(number - 1);
    document.querySelector('.game-shell').scrollIntoView({ behavior: reducedMotion ? 'auto' : 'smooth', block: 'start' });
  });
  $('reviewAttempt').addEventListener('click', () => {
    $('attemptPlayback').hidden = !$('attemptPlayback').hidden;
    if (!$('attemptPlayback').hidden) $('attemptPlayback').play().catch(() => {});
  });
  $('zhToggle').addEventListener('click', () => {
    const show = $('sentenceZh').hidden;
    $('sentenceZh').hidden = !show;
    $('zhToggle').textContent = show ? '隱藏中文意思' : '顯示中文意思';
    $('zhToggle').setAttribute('aria-expanded', String(show));
  });
  ['openMap', 'openMapTop'].forEach(id => $(id).addEventListener('click', () => { renderMap(); openDialog('mapDialog'); }));
  $('helpBtn').addEventListener('click', () => openDialog('helpDialog'));
  document.querySelectorAll('[data-close]').forEach(button => button.addEventListener('click', () => $(button.dataset.close).close()));
  document.querySelectorAll('dialog').forEach(dialog => dialog.addEventListener('click', event => { if (event.target === dialog) dialog.close(); }));
  $('mapSearch').addEventListener('input', renderMap);
  $('mapFilter').addEventListener('change', renderMap);
  groups.forEach(group => $('mapFilter').insertAdjacentHTML('beforeend', `<option value="${group.id}">${group.emoji} ${group.id}. ${group.zh}</option>`));
  document.addEventListener('keydown', event => {
    if (/INPUT|TEXTAREA|SELECT/.test(event.target.tagName) || document.querySelector('dialog[open]')) return;
    if (event.code === 'Space') { event.preventDefault(); playReference(1); }
    if (event.key.toLowerCase() === 'r') { event.preventDefault(); $('recordBtn').click(); }
  });
  window.addEventListener('beforeunload', () => { sessionId++; cleanupMedia(); if (attemptUrl) URL.revokeObjectURL(attemptUrl); });
  window.addEventListener('resize', () => {
    if (!$('result').hidden) {
      const canvas = $('pitchChart');
      // Keep the chart crisp after rotation; curves are read from its latest render data only during scoring.
      canvas.style.width = '100%';
    }
  });

  renderLevels(); renderStats(); setSentence(currentIndex);
})();
