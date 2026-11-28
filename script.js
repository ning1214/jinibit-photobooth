
// ==============================
// 取得 HTML 元素
// ==============================

const home = document.getElementById("home");
const studio = document.getElementById("studio");
const result = document.getElementById("result");

const startBtn = document.getElementById("startBtn");
const captureBtn = document.getElementById("captureBtn");
const retakeBtn = document.getElementById("retakeBtn");
const nextBtn = document.getElementById("nextBtn");
const saveBtn = document.getElementById("saveBtn");
const restartBtn = document.getElementById("restartBtn");

const shootControls =
  document.getElementById("shootControls");

const reviewControls =
  document.getElementById("reviewControls");

const video = document.getElementById("camera");

const uploadInput =
  document.getElementById("uploadInput");

const photoPreview =
  document.getElementById("photoPreview");

const photoPreviewCtx =
  photoPreview.getContext("2d");

const overlay =
  document.getElementById("overlay");

const overlayCtx =
  overlay.getContext("2d");

const resultCanvas =
  document.getElementById("resultCanvas");

const resultCtx =
  resultCanvas.getContext("2d");

const savePreview =
  document.getElementById("savePreview");

const saveHint =
  document.getElementById("saveHint");

const photoTitle =
  document.getElementById("photoTitle");

const statusText =
  document.getElementById("status");


// ==============================
// 四格照片的位置
// ==============================

const areas = [
  { x: 83, y: 81, w: 498, h: 539 },
  { x: 622, y: 83, w: 495, h: 537 },
  { x: 83, y: 660, w: 496, h: 540 },
  { x: 620, y: 658, w: 500, h: 544 }
];


// ==============================
// 基本狀態
// ==============================

let currentPhoto = 0;

let photos = [null, null, null, null];

let cameraStream = null;

let busy = false;

let isReviewing = false;

let savedImageURL = null;


// 相機放大倍率
// 1 代表維持原始裁切比例

const CAMERA_ZOOM = 1;

video.style.transform =
  `scaleX(-1) scale(${CAMERA_ZOOM})`;


// ==============================
// 載入圖片
// ==============================

function loadImage(src) {

  return new Promise((resolve, reject) => {

    const img = new Image();

    img.onload = () => resolve(img);
    img.onerror = reject;

    img.src = src;

  });

}

let characters;
let frame;

const assetsReady = Promise.all([

  loadImage("assets/characters.png"),
  loadImage("assets/frame.png")

]).then(([charImg, frameImg]) => {

  characters = charImg;
  frame = frameImg;

});

assetsReady.catch(error => {

  console.error("圖片載入失敗：", error);

});


// ==============================
// 維持照片比例並裁切
// ==============================

function drawCover(
  ctx,
  source,
  width,
  height,
  zoom = 1
) {

  const sw =
    source.videoWidth ||
    source.naturalWidth ||
    source.width;

  const sh =
    source.videoHeight ||
    source.naturalHeight ||
    source.height;

  if (!sw || !sh) {

    throw new Error("照片尚未準備完成");

  }

  const scale =
    Math.max(width / sw, height / sh) * zoom;

  const cropW = width / scale;
  const cropH = height / scale;

  const sx = (sw - cropW) / 2;
  const sy = (sh - cropH) / 2;

  ctx.drawImage(

    source,

    sx,
    sy,
    cropW,
    cropH,

    0,
    0,
    width,
    height

  );

}


// ==============================
// 製作單格照片
// ==============================

function makePhoto(source) {

  const area = areas[currentPhoto];

  const canvas = document.createElement("canvas");

  canvas.width = area.w;
  canvas.height = area.h;

  const ctx = canvas.getContext("2d");

  // 相機拍攝時左右翻轉

  if (source === video) {

    ctx.save();

    ctx.translate(area.w, 0);
    ctx.scale(-1, 1);

    drawCover(
      ctx,
      source,
      area.w,
      area.h,
      CAMERA_ZOOM
    );

    ctx.restore();

  } else {

    // 上傳照片不翻轉、不額外放大

    drawCover(
      ctx,
      source,
      area.w,
      area.h
    );

  }

  return canvas;

}


// ==============================
// 更新目前這格的 SKZOO
// ==============================

function updateOverlay() {

  const area = areas[currentPhoto];

  overlay.width = area.w;
  overlay.height = area.h;

  overlayCtx.clearRect(
    0,
    0,
    area.w,
    area.h
  );

  overlayCtx.drawImage(

    characters,

    area.x,
    area.y,
    area.w,
    area.h,

    0,
    0,
    area.w,
    area.h

  );

  document.querySelector(".camera-box")
    .style.aspectRatio =
      `${area.w} / ${area.h}`;

  photoTitle.textContent =
    `PHOTO ${currentPhoto + 1} / 4`;

}


// ==============================
// 顯示拍攝模式
// ==============================

function showShooting() {

  isReviewing = false;

  // 隱藏靜止照片

  photoPreview.classList.add("hidden");

  // 顯示即時相機

  if (cameraStream) {

    video.classList.remove("hidden");

  } else {

    video.classList.add("hidden");

  }

  // 顯示拍照、上傳

  shootControls.classList.remove("hidden");

  // 隱藏重拍、下一張

  reviewControls.classList.add("hidden");

}


// ==============================
// 顯示確認模式
// ==============================

function showReview(photoCanvas) {

  photos[currentPhoto] = photoCanvas;

  isReviewing = true;

  // 設定預覽照片尺寸

  photoPreview.width = photoCanvas.width;
  photoPreview.height = photoCanvas.height;

  photoPreviewCtx.clearRect(

    0,
    0,
    photoPreview.width,
    photoPreview.height

  );

  // 顯示剛剛拍下來的照片

  photoPreviewCtx.drawImage(
    photoCanvas,
    0,
    0
  );

  photoPreview.classList.remove("hidden");

  // 隱藏即時相機

  video.classList.add("hidden");

  // 隱藏拍照、上傳

  shootControls.classList.add("hidden");

  // 顯示重拍、下一張

  reviewControls.classList.remove("hidden");

  if (currentPhoto === 3) {

    statusText.textContent =
      "最後一張！確認照片後就完成囉 ♡";

  } else {

    statusText.textContent =
      "確認照片，或是再拍一次 ♡";

  }

}


// ==============================
// START 開始拍貼
// ==============================

startBtn.onclick = async function () {

  if (busy) return;

  busy = true;

  try {

    await assetsReady;

    stopCamera();
    clearSavePreview();

    currentPhoto = 0;

    photos = [null, null, null, null];

    isReviewing = false;

    home.classList.add("hidden");
    result.classList.add("hidden");
    studio.classList.remove("hidden");

    updateOverlay();
    showShooting();

    statusText.textContent =
      "按拍照開啟相機，或直接上傳照片 ♡";

  } catch (error) {

    console.error(error);

    alert("插畫載入失敗，請檢查 assets 資料夾。");

  } finally {

    busy = false;

  }

};


// ==============================
// 拍照按鈕
// ==============================

captureBtn.onclick = async function () {

  if (busy || isReviewing) return;

  busy = true;

  try {

    // 第一次按下拍照，先開啟相機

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

      showShooting();

      await video.play();

      statusText.textContent =
        "相機已開啟！再按一次拍照 ♡";

      return;

    }

    // 等待相機準備完成

    if (video.readyState < 2) {

      statusText.textContent =
        "相機準備中，請稍等一下 ♡";

      return;

    }

    // 拍下照片

    const photo = makePhoto(video);

    // 進入確認模式

    showReview(photo);

  } catch (error) {

    console.error(error);

    stopCamera();
    showShooting();

    statusText.textContent =
      "無法使用相機，請再試一次或改用上傳照片。";

  } finally {

    busy = false;

  }

};


// ==============================
// 上傳照片
// ==============================

uploadInput.onchange = async function () {

  const file = uploadInput.files[0];

  if (!file || busy || isReviewing) {

    uploadInput.value = "";

    return;

  }

  busy = true;

  let imageURL = null;

  try {

    if (file.type && !file.type.startsWith("image/")) {

      throw new Error("請選擇圖片檔案");

    }

    imageURL = URL.createObjectURL(file);

    const uploadedImage =
      await loadImage(imageURL);

    const photo = makePhoto(uploadedImage);

    // 上傳照片也進入確認模式

    showReview(photo);

  } catch (error) {

    console.error(error);

    statusText.textContent =
      "照片上傳失敗，請換一張圖片試試。";

  } finally {

    if (imageURL) {

      URL.revokeObjectURL(imageURL);

    }

    uploadInput.value = "";

    busy = false;

  }

};


// ==============================
// 重拍目前這一格
// ==============================

retakeBtn.onclick = function () {

  if (busy || !isReviewing) return;

  // 清除目前這格的照片

  photos[currentPhoto] = null;

  photoPreviewCtx.clearRect(

    0,
    0,
    photoPreview.width,
    photoPreview.height

  );

  // 回到拍攝模式

  showShooting();

  statusText.textContent =
    `重新拍攝或上傳第 ${currentPhoto + 1} 張 ♡`;

};


// ==============================
// 下一張
// ==============================

nextBtn.onclick = async function () {

  if (busy || !isReviewing) return;

  if (!photos[currentPhoto]) return;

  busy = true;

  try {

    // 第四張確認完成

    if (currentPhoto === 3) {

      await generateResult();

      isReviewing = false;

      return;

    }

    // 進入下一格

    currentPhoto++;

    updateOverlay();

    showShooting();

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


// ==============================
// 清除上一輪的儲存預覽
// ==============================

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


// ==============================
// 合成最後四格拍貼
// ==============================

async function generateResult() {

  await assetsReady;

  if (photos.some(photo => !photo)) {

    throw new Error("尚未完成四張照片");

  }

  clearSavePreview();

  resultCanvas.width = frame.naturalWidth;
  resultCanvas.height = frame.naturalHeight;

  resultCtx.clearRect(

    0,
    0,
    resultCanvas.width,
    resultCanvas.height

  );

  // 放入四張照片

  photos.forEach((photo, i) => {

    const a = areas[i];

    resultCtx.drawImage(

      photo,

      a.x,
      a.y,
      a.w,
      a.h

    );

  });

  // 疊上 SKZOO

  resultCtx.drawImage(characters, 0, 0);

  // 疊上完整相框

  resultCtx.drawImage(frame, 0, 0);

  // 顯示完成頁面

  studio.classList.add("hidden");

  result.classList.remove("hidden");

  // 關閉相機

  stopCamera();

}


// ==============================
// 停止相機
// ==============================

function stopCamera() {

  if (!cameraStream) return;

  cameraStream.getTracks().forEach(track => {

    track.stop();

  });

  cameraStream = null;

  video.srcObject = null;

}


// ==============================
// 下載照片
// ==============================

saveBtn.onclick = async function () {

  if (busy) return;

  busy = true;

  try {

    // 將 Canvas 轉成 PNG

    if (!savedImageURL) {

      const blob =
        await new Promise((resolve, reject) => {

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

    resultCanvas.classList.add("hidden");

    // 自動下載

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


// ==============================
// 重新開始
// ==============================

restartBtn.onclick = function () {

  if (busy) return;

  stopCamera();

  clearSavePreview();

  currentPhoto = 0;

  photos = [null, null, null, null];

  isReviewing = false;

  photoPreviewCtx.clearRect(

    0,
    0,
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
