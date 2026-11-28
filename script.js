
const home = document.getElementById("home");
const studio = document.getElementById("studio");
const result = document.getElementById("result");

const savePreview = document.getElementById("savePreview");
const saveHint = document.getElementById("saveHint");

const startBtn = document.getElementById("startBtn");
const captureBtn = document.getElementById("captureBtn");
const retakeBtn = document.getElementById("retakeBtn");
const nextBtn = document.getElementById("nextBtn");
const saveBtn = document.getElementById("saveBtn");
const restartBtn = document.getElementById("restartBtn");

const video = document.getElementById("camera");
const uploadedPreview = document.getElementById("uploadedPreview");
const uploadInput = document.getElementById("uploadInput");
const uploadLabel = document.getElementById("uploadLabel");

const photoPreview = document.getElementById("photoPreview");
const photoPreviewCtx = photoPreview.getContext("2d");

const overlay = document.getElementById("overlay");
const overlayCtx = overlay.getContext("2d");

const resultCanvas = document.getElementById("resultCanvas");
const resultCtx = resultCanvas.getContext("2d");

const photoTitle = document.getElementById("photoTitle");
const statusText = document.getElementById("status");


// 四格照片的位置
const areas = [
  { x: 83, y: 81, w: 498, h: 539 },
  { x: 622, y: 83, w: 495, h: 537 },
  { x: 83, y: 660, w: 496, h: 540 },
  { x: 620, y: 658, w: 500, h: 544 }
];

let currentPhoto = 0;
let photos = [null, null, null, null];
let cameraStream = null;
let uploadedImage = null;
let busy = false;

// 是否正在確認照片
let isReviewing = false;

// 儲存圖片的暫時網址
let savedImageURL = null;


// 載入圖片
function loadImage(src) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = reject;
    img.src = src;
  });
}

const assetsReady = Promise.all([
  loadImage("assets/characters.png"),
  loadImage("assets/frame.png")
]);

let characters;
let frame;

assetsReady.then(([charImg, frameImg]) => {
  characters = charImg;
  frame = frameImg;
}).catch(error => {
  console.error("圖片載入失敗：", error);
});


// 讓照片填滿指定區域，不拉伸變形
function drawCover(ctx, source, width, height) {

  const sw = source.videoWidth
    || source.naturalWidth
    || source.width;

  const sh = source.videoHeight
    || source.naturalHeight
    || source.height;

  if (!sw || !sh) {
    throw new Error("照片尚未準備完成");
  }

  const scale = Math.max(width / sw, height / sh);

  const cropW = width / scale;
  const cropH = height / scale;

  const sx = (sw - cropW) / 2;
  const sy = (sh - cropH) / 2;

  ctx.drawImage(
    source,
    sx, sy, cropW, cropH,
    0, 0, width, height
  );
}


// 製作單格照片
function makePhoto(source) {

  const area = areas[currentPhoto];

  const canvas = document.createElement("canvas");

  canvas.width = area.w;
  canvas.height = area.h;

  const ctx = canvas.getContext("2d");

  // 相機拍攝時鏡像翻轉
  if (source === video) {

    ctx.save();

    ctx.translate(area.w, 0);
    ctx.scale(-1, 1);

    drawCover(ctx, source, area.w, area.h);

    ctx.restore();

  } else {

    // 上傳照片不翻轉
    drawCover(ctx, source, area.w, area.h);

  }

  return canvas;
}


// 顯示目前這一格的 SKZOO
function updateOverlay() {

  const area = areas[currentPhoto];

  overlay.width = area.w;
  overlay.height = area.h;

  overlayCtx.clearRect(
    0, 0, area.w, area.h
  );

  overlayCtx.drawImage(
    characters,
    area.x, area.y, area.w, area.h,
    0, 0, area.w, area.h
  );

  document.querySelector(".camera-box").style.aspectRatio =
    `${area.w} / ${area.h}`;

  photoTitle.textContent =
    `PHOTO ${currentPhoto + 1} / 4`;
}


// 顯示拍攝頁面
function showStudio() {

  home.classList.add("hidden");
  result.classList.add("hidden");
  studio.classList.remove("hidden");

}


// 顯示拍攝模式
function showSource() {

  isReviewing = false;

  // 隱藏靜止照片
  photoPreview.classList.add("hidden");
  uploadedPreview.classList.add("hidden");
  uploadedPreview.removeAttribute("src");

  // 如果相機已開啟，就顯示相機
  if (cameraStream) {

    video.classList.remove("hidden");

  } else {

    video.classList.add("hidden");

  }

  // 顯示拍照與上傳按鈕
  captureBtn.classList.remove("hidden");
  uploadLabel.classList.remove("hidden");

  // 隱藏重拍與下一張按鈕
  retakeBtn.classList.add("hidden");
  nextBtn.classList.add("hidden");

}


// 開始拍貼
startBtn.onclick = async function () {

  if (busy) return;
  busy = true;

  try {

    await assetsReady;

    currentPhoto = 0;
    photos = [null, null, null, null];
    uploadedImage = null;
    isReviewing = false;

    showStudio();
    updateOverlay();
    showSource();

    statusText.textContent =
      "按拍照開啟相機，或直接上傳照片 ♡";

  } catch (error) {

    console.error(error);
    alert("插畫載入失敗，請檢查 assets 資料夾。");

  } finally {

    busy = false;

  }

};


// 拍完照片後，進入確認模式
function finishPhoto(photoCanvas) {

  // 暫時儲存目前這一格的照片
  photos[currentPhoto] = photoCanvas;

  isReviewing = true;

  // 設定靜止照片的尺寸
  photoPreview.width = photoCanvas.width;
  photoPreview.height = photoCanvas.height;

  photoPreviewCtx.clearRect(
    0, 0,
    photoPreview.width,
    photoPreview.height
  );

  // 顯示剛拍下來的照片
  photoPreviewCtx.drawImage(photoCanvas, 0, 0);

  photoPreview.classList.remove("hidden");

  // 隱藏即時相機畫面
  video.classList.add("hidden");
  uploadedPreview.classList.add("hidden");

  // 隱藏拍照與上傳
  captureBtn.classList.add("hidden");
  uploadLabel.classList.add("hidden");

  // 顯示重拍與下一張
  retakeBtn.classList.remove("hidden");
  nextBtn.classList.remove("hidden");

  // 第四張顯示不同提示
  if (currentPhoto === 3) {

    statusText.textContent =
      "最後一張！確認照片後就完成囉 ♡";

  } else {

    statusText.textContent =
      "喜歡這張照片嗎？可以重拍或前往下一張 ♡";

  }

}


// 使用相機拍照
captureBtn.onclick = async function () {

  if (busy || isReviewing) return;

  busy = true;

  try {

    // 第一次按拍照：開啟相機
    if (!cameraStream) {

      if (!navigator.mediaDevices?.getUserMedia) {
        throw new Error("此瀏覽器不支援相機");
      }

      cameraStream =
        await navigator.mediaDevices.getUserMedia({
          video: {
            facingMode: "user",
            width: { ideal: 1280 },
            height: { ideal: 720 }
          },
          audio: false
        });

      video.srcObject = cameraStream;

      showSource();

      await video.play();

      statusText.textContent =
        "相機已開啟！再按一次拍照 ♡";

      return;

    }

    // 相機尚未準備完成
    if (video.readyState < 2) {

      statusText.textContent =
        "相機準備中，請稍等一下 ♡";

      return;

    }

    // 拍照並進入確認模式
    const photo = makePhoto(video);

    finishPhoto(photo);

  } catch (error) {

    console.error(error);

    stopCamera();
    showSource();

    statusText.textContent =
      "無法使用相機，請再試一次或改用上傳照片。";

  } finally {

    busy = false;

  }

};


// 從手機或電腦上傳照片
uploadInput.onchange = async function () {

  const file = uploadInput.files[0];

  if (!file || busy || isReviewing) {
    uploadInput.value = "";
    return;
  }

  busy = true;

  try {

    if (file.type && !file.type.startsWith("image/")) {
      throw new Error("請選擇圖片檔案");
    }

    const url = URL.createObjectURL(file);

    try {

      uploadedImage = await loadImage(url);

      const photo = makePhoto(uploadedImage);

      // 上傳照片也進入確認模式
      finishPhoto(photo);

    } finally {

      URL.revokeObjectURL(url);
      uploadedImage = null;

    }

  } catch (error) {

    console.error(error);

    statusText.textContent =
      "照片上傳失敗，請換一張圖片試試。";

  } finally {

    uploadInput.value = "";
    busy = false;

  }

};


// 重拍目前這一格
retakeBtn.onclick = function () {

  if (busy || !isReviewing) return;

  // 清除目前這一格的照片
  photos[currentPhoto] = null;

  uploadedImage = null;

  photoPreviewCtx.clearRect(
    0, 0,
    photoPreview.width,
    photoPreview.height
  );

  // 回到同一格的拍攝模式
  showSource();

  statusText.textContent =
    `重新拍攝或上傳第 ${currentPhoto + 1} 張 ♡`;

};


// 確認照片，前往下一張
nextBtn.onclick = async function () {

  if (busy || !isReviewing) return;

  if (!photos[currentPhoto]) return;

  busy = true;

  try {

    // 第四張確認完成，合成拍貼
    if (currentPhoto === 3) {

      await generateResult();

      isReviewing = false;

      return;

    }

    // 前往下一格
    currentPhoto++;

    uploadedImage = null;

    updateOverlay();
    showSource();

    statusText.textContent =
      `現在拍第 ${currentPhoto + 1} 張 ♡`;

  } catch (error) {

    console.error(error);

    statusText.textContent =
      "照片處理失敗，請再試一次。";

  } finally {

    busy = false;

  }

};


// 清除上一輪下載的圖片
function clearSavePreview() {

  savePreview.classList.add("hidden");
  savePreview.removeAttribute("src");
  saveHint.classList.add("hidden");

  resultCanvas.classList.remove("hidden");

  if (savedImageURL) {

    URL.revokeObjectURL(savedImageURL);
    savedImageURL = null;

  }

}


// 合成最後的四格拍貼
async function generateResult() {

  await assetsReady;

  // 清除上一次的儲存預覽
  clearSavePreview();

  resultCanvas.width = frame.naturalWidth;
  resultCanvas.height = frame.naturalHeight;

  resultCtx.clearRect(
    0, 0,
    resultCanvas.width,
    resultCanvas.height
  );

  // 放入四張確認完成的照片
  photos.forEach((photo, i) => {

    const a = areas[i];

    resultCtx.drawImage(
      photo,
      a.x, a.y, a.w, a.h
    );

  });

  // 疊上 SKZOO
  resultCtx.drawImage(characters, 0, 0);

  // 疊上完整相框
  resultCtx.drawImage(frame, 0, 0);

  studio.classList.add("hidden");
  result.classList.remove("hidden");

  // 完成後關閉相機
  stopCamera();

}


// 停止相機
function stopCamera() {

  if (!cameraStream) return;

  cameraStream.getTracks().forEach(
    track => track.stop()
  );

  cameraStream = null;
  video.srcObject = null;

}


// 下載 PNG
saveBtn.onclick = async function () {

  if (busy) return;

  busy = true;

  try {

    // 將合成照片轉成 PNG
    if (!savedImageURL) {

      const blob = await new Promise((resolve, reject) => {

        resultCanvas.toBlob(
          result => result
            ? resolve(result)
            : reject(new Error("PNG 產生失敗")),
          "image/png"
        );

      });

      savedImageURL = URL.createObjectURL(blob);

    }

    // 顯示可以長按儲存的圖片
    savePreview.src = savedImageURL;

    savePreview.classList.remove("hidden");
    saveHint.classList.remove("hidden");

    // 隱藏原本的 canvas
    resultCanvas.classList.add("hidden");

    // 下載照片
    const link = document.createElement("a");

    link.href = savedImageURL;
    link.download = "SKZOO-RUN-IT.png";

    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);

  } catch (error) {

    console.error("儲存失敗：", error);

    alert("照片產生失敗，請再試一次。");

  } finally {

    busy = false;

  }

};


// 重新開始
restartBtn.onclick = function () {

  if (busy) return;

  stopCamera();
  clearSavePreview();

  currentPhoto = 0;
  photos = [null, null, null, null];

  uploadedImage = null;
  isReviewing = false;

  photoPreviewCtx.clearRect(
    0, 0,
    photoPreview.width,
    photoPreview.height
  );

  photoPreview.classList.add("hidden");

  result.classList.add("hidden");
  studio.classList.add("hidden");
  home.classList.remove("hidden");

};


// 離開頁面時關閉相機
window.addEventListener("pagehide", stopCamera);
