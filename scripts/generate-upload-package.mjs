import { copyFileSync, existsSync, mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { deflateSync } from "node:zlib";

const root = process.cwd();
const outDir = join(root, "Toss Upload file", "v1");
const assetsDir = join(outDir, "assets");
mkdirSync(assetsDir, { recursive: true });

const aitSource = join(root, "mallangkongtteok-diary.ait");
if (existsSync(aitSource)) {
  copyFileSync(aitSource, join(outDir, "mallangkongtteok-diary-v1.ait"));
}

const colors = {
  ink: [78, 52, 46, 255],
  outline: [107, 73, 62, 255],
  bg: [255, 247, 239, 255],
  peach: [248, 220, 205, 255],
  floor: [243, 200, 178, 255],
  pink: [246, 184, 198, 255],
  pinkDark: [216, 126, 150, 255],
  cream: [255, 248, 237, 255],
  green: [79, 128, 125, 255],
  mint: [183, 216, 192, 255],
  yellow: [255, 223, 189, 255],
  brown: [185, 120, 69, 255],
  blackCat: [60, 58, 68, 255],
  blue: [82, 111, 152, 255],
  white: [255, 245, 239, 255],
  shadow: [130, 98, 84, 80]
};

const textMap = {
  "0": ["111", "101", "101", "101", "111"],
  "1": ["010", "110", "010", "010", "111"],
  "2": ["111", "001", "111", "100", "111"],
  "3": ["111", "001", "111", "001", "111"],
  "4": ["101", "101", "111", "001", "001"],
  "5": ["111", "100", "111", "001", "111"],
  "6": ["111", "100", "111", "101", "111"],
  "7": ["111", "001", "010", "010", "010"],
  "8": ["111", "101", "111", "101", "111"],
  "9": ["111", "101", "111", "001", "111"],
  A: ["010", "101", "111", "101", "101"],
  B: ["110", "101", "110", "101", "110"],
  C: ["111", "100", "100", "100", "111"],
  D: ["110", "101", "101", "101", "110"],
  E: ["111", "100", "110", "100", "111"],
  F: ["111", "100", "110", "100", "100"],
  G: ["111", "100", "101", "101", "111"],
  H: ["101", "101", "111", "101", "101"],
  I: ["111", "010", "010", "010", "111"],
  J: ["001", "001", "001", "101", "111"],
  K: ["101", "101", "110", "101", "101"],
  L: ["100", "100", "100", "100", "111"],
  M: ["101", "111", "111", "101", "101"],
  N: ["101", "111", "111", "111", "101"],
  O: ["111", "101", "101", "101", "111"],
  P: ["110", "101", "110", "100", "100"],
  Q: ["111", "101", "101", "111", "001"],
  R: ["110", "101", "110", "101", "101"],
  S: ["111", "100", "111", "001", "111"],
  T: ["111", "010", "010", "010", "010"],
  U: ["101", "101", "101", "101", "111"],
  V: ["101", "101", "101", "101", "010"],
  W: ["101", "101", "111", "111", "101"],
  X: ["101", "101", "010", "101", "101"],
  Y: ["101", "101", "010", "010", "010"],
  Z: ["111", "001", "010", "100", "111"],
  " ": ["0", "0", "0", "0", "0"],
  "-": ["0", "0", "111", "0", "0"]
};

class Image {
  constructor(width, height, bg = colors.bg) {
    this.width = width;
    this.height = height;
    this.data = new Uint8Array(width * height * 4);
    this.clear(bg);
  }

  clear(color) {
    for (let i = 0; i < this.data.length; i += 4) {
      this.data.set(color, i);
    }
  }

  set(x, y, color) {
    if (x < 0 || y < 0 || x >= this.width || y >= this.height) return;
    const i = (Math.floor(y) * this.width + Math.floor(x)) * 4;
    const alpha = color[3] / 255;
    if (alpha >= 1) {
      this.data.set(color, i);
      return;
    }
    this.data[i] = Math.round(color[0] * alpha + this.data[i] * (1 - alpha));
    this.data[i + 1] = Math.round(color[1] * alpha + this.data[i + 1] * (1 - alpha));
    this.data[i + 2] = Math.round(color[2] * alpha + this.data[i + 2] * (1 - alpha));
    this.data[i + 3] = 255;
  }

  rect(x, y, w, h, color) {
    for (let yy = Math.floor(y); yy < y + h; yy += 1) {
      for (let xx = Math.floor(x); xx < x + w; xx += 1) {
        this.set(xx, yy, color);
      }
    }
  }

  circle(cx, cy, r, color) {
    const rr = r * r;
    for (let y = Math.floor(cy - r); y <= cy + r; y += 1) {
      for (let x = Math.floor(cx - r); x <= cx + r; x += 1) {
        if ((x - cx) ** 2 + (y - cy) ** 2 <= rr) this.set(x, y, color);
      }
    }
  }

  roundedRect(x, y, w, h, r, color) {
    this.rect(x + r, y, w - r * 2, h, color);
    this.rect(x, y + r, w, h - r * 2, color);
    this.circle(x + r, y + r, r, color);
    this.circle(x + w - r - 1, y + r, r, color);
    this.circle(x + r, y + h - r - 1, r, color);
    this.circle(x + w - r - 1, y + h - r - 1, r, color);
  }

  text(text, x, y, scale, color) {
    let cursor = x;
    for (const raw of text.toUpperCase()) {
      const glyph = textMap[raw] ?? textMap[" "];
      glyph.forEach((row, yy) => {
        [...row].forEach((cell, xx) => {
          if (cell === "1") this.rect(cursor + xx * scale, y + yy * scale, scale, scale, color);
        });
      });
      cursor += 4 * scale;
    }
  }

  save(path) {
    writeFileSync(path, encodePng(this.width, this.height, this.data));
  }
}

function crc32(buf) {
  let c = ~0;
  for (const b of buf) {
    c ^= b;
    for (let k = 0; k < 8; k += 1) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  }
  return ~c >>> 0;
}

function chunk(type, data) {
  const typeBuf = Buffer.from(type);
  const body = Buffer.concat([typeBuf, data]);
  const out = Buffer.alloc(12 + data.length);
  out.writeUInt32BE(data.length, 0);
  typeBuf.copy(out, 4);
  data.copy(out, 8);
  out.writeUInt32BE(crc32(body), 8 + data.length);
  return out;
}

function encodePng(width, height, rgba) {
  const raw = Buffer.alloc((width * 4 + 1) * height);
  for (let y = 0; y < height; y += 1) {
    raw[y * (width * 4 + 1)] = 0;
    Buffer.from(rgba.subarray(y * width * 4, (y + 1) * width * 4)).copy(raw, y * (width * 4 + 1) + 1);
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8;
  ihdr[9] = 6;
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk("IHDR", ihdr),
    chunk("IDAT", deflateSync(raw, { level: 9 })),
    chunk("IEND", Buffer.alloc(0))
  ]);
}

function drawMalkong(img, x, y, s, body = colors.pink, accent = colors.pinkDark, kind = "rabbit") {
  const o = colors.outline;
  img.circle(x, y + 12 * s, 14 * s, o);
  img.circle(x, y + 11 * s, 11 * s, body);
  img.circle(x, y + 17 * s, 6 * s, colors.cream);
  if (kind === "rabbit") {
    img.roundedRect(x - 8 * s, y - 20 * s, 5 * s, 20 * s, 2 * s, o);
    img.roundedRect(x + 3 * s, y - 20 * s, 5 * s, 20 * s, 2 * s, o);
    img.roundedRect(x - 7 * s, y - 18 * s, 3 * s, 17 * s, 1 * s, body);
    img.roundedRect(x + 4 * s, y - 18 * s, 3 * s, 17 * s, 1 * s, body);
  }
  if (kind === "cat") {
    img.circle(x - 9 * s, y - 1 * s, 5 * s, o);
    img.circle(x + 9 * s, y - 1 * s, 5 * s, o);
    img.circle(x - 8 * s, y, 3 * s, body);
    img.circle(x + 8 * s, y, 3 * s, body);
  }
  if (kind === "dog") {
    img.roundedRect(x - 18 * s, y + 1 * s, 9 * s, 15 * s, 4 * s, accent);
    img.roundedRect(x + 9 * s, y + 1 * s, 9 * s, 15 * s, 4 * s, accent);
  }
  if (kind === "penguin") {
    img.circle(x, y + 10 * s, 9 * s, colors.cream);
    img.rect(x - 3 * s, y + 8 * s, 6 * s, 3 * s, accent);
  }
  img.circle(x - 5 * s, y + 8 * s, 1.5 * s, colors.ink);
  img.circle(x + 5 * s, y + 8 * s, 1.5 * s, colors.ink);
  img.rect(x - 1 * s, y + 12 * s, 2 * s, 2 * s, accent);
  img.circle(x - 9 * s, y + 13 * s, 2 * s, [245, 163, 173, 255]);
  img.circle(x + 9 * s, y + 13 * s, 2 * s, [245, 163, 173, 255]);
}

function drawRoom(img, x, y, w, h) {
  img.roundedRect(x, y, w, h, Math.max(10, w * 0.025), colors.peach);
  img.rect(x, y + h * 0.32, w, h * 0.68, colors.floor);
  img.roundedRect(x + w * 0.1, y + h * 0.45, w * 0.8, h * 0.38, w * 0.035, colors.brown);
  img.roundedRect(x + w * 0.13, y + h * 0.48, w * 0.74, h * 0.31, w * 0.025, colors.yellow);
  img.roundedRect(x + w * 0.08, y + h * 0.1, w * 0.23, h * 0.17, w * 0.02, colors.cream);
  img.roundedRect(x + w * 0.67, y + h * 0.11, w * 0.22, h * 0.16, w * 0.03, colors.mint);
}

function makeIcon(size) {
  const img = new Image(size, size, colors.peach);
  img.circle(size / 2, size / 2, size * 0.42, colors.cream);
  img.circle(size / 2, size / 2, size * 0.36, [255, 239, 227, 255]);
  drawMalkong(img, size / 2, size * 0.48, size / 48, colors.pink, colors.pinkDark, "rabbit");
  img.circle(size * 0.35, size * 0.75, size * 0.045, colors.mint);
  img.circle(size * 0.65, size * 0.75, size * 0.045, colors.yellow);
  return img;
}

for (const size of [1024, 600, 512, 192, 180, 167, 152, 120]) {
  makeIcon(size).save(join(assetsDir, `app-logo-${size}x${size}.png`));
}

const thumb = new Image(1932, 828, colors.bg);
drawRoom(thumb, 70, 76, 1120, 676);
drawMalkong(thumb, 420, 470, 9, colors.pink, colors.pinkDark, "rabbit");
drawMalkong(thumb, 650, 520, 8, colors.blackCat, [242, 200, 91, 255], "cat");
drawMalkong(thumb, 835, 455, 8, colors.blue, [240, 168, 76, 255], "penguin");
thumb.roundedRect(1290, 142, 500, 96, 24, colors.green);
thumb.roundedRect(1290, 286, 410, 56, 16, colors.pink);
thumb.roundedRect(1290, 374, 530, 56, 16, colors.yellow);
thumb.text("MALKONG DIARY", 1308, 166, 9, colors.cream);
thumb.text("ONE LINE A DAY", 1302, 300, 7, colors.ink);
thumb.text("COLLECT FRIENDS", 1302, 388, 7, colors.ink);
thumb.save(join(assetsDir, "thumbnail-1932x828.png"));

for (let i = 1; i <= 3; i += 1) {
  const shot = new Image(636, 1048, colors.bg);
  drawRoom(shot, 28, 34, 580, 690);
  drawMalkong(shot, 210, 505, 5.2, colors.pink, colors.pinkDark, "rabbit");
  drawMalkong(shot, 330, 548, 4.8, i === 1 ? colors.blue : colors.blackCat, i === 1 ? [240, 168, 76, 255] : [242, 200, 91, 255], i === 1 ? "penguin" : "cat");
  if (i >= 2) drawMalkong(shot, 445, 490, 4.5, colors.brown, [124, 75, 47, 255], "dog");
  shot.roundedRect(42, 752, 552, 108, 16, colors.cream);
  shot.text(i === 1 ? "ONE LINE" : i === 2 ? "DRAG SOFT" : "COLLECTION", 70, 782, 9, colors.ink);
  shot.roundedRect(42, 888, 552, 96, 16, i === 3 ? colors.mint : colors.yellow);
  shot.text(i === 3 ? "8 FRIENDS" : "TODAY OK", 70, 920, 8, colors.ink);
  shot.save(join(assetsDir, `screenshot-${i}-636x1048.png`));
}

writeFileSync(
  join(outDir, "upload-info.md"),
  `# 말랑콩떡 다이어리 v1 앱인토스 업로드 패키지

## 콘솔 입력값

- 앱 이름: 말랑콩떡 다이어리
- appName: mallangkongtteok-diary
- 앱 유형: 게임
- 부제: 하루 한 줄 감정 일기로 말콩이를 모아요
- 카테고리 제안: 캐주얼 / 힐링 / 수집
- 주요 색상: #F6B8C6
- 고객센터 이메일: TODO
- 개인정보처리방침 URL: TODO

## 업로드 파일

- 앱 번들: mallangkongtteok-diary-v1.ait
- 앱 로고: assets/app-logo-600x600.png
- 썸네일: assets/thumbnail-1932x828.png
- 세로 스크린샷: assets/screenshot-1-636x1048.png, assets/screenshot-2-636x1048.png, assets/screenshot-3-636x1048.png

## 현재 MVP 정책

- 토스 로그인 없음
- 인앱 결제 없음
- 인앱 광고 없음
- 리더보드 없음
- 권한 요청 없음
- 서버 저장 없음
- 일기 데이터는 기기 로컬 저장
- 확률형 아이템 없음

## 제출 전 TODO

1. 고객센터 이메일을 확정한다.
2. 개인정보처리방침 URL을 배포 가능한 주소로 준비한다.
3. 게임 등급분류 증빙을 준비한다.
4. 콘솔 appName이 mallangkongtteok-diary인지 확인한다.
5. 앱 로고/썸네일/스크린샷이 콘솔 미리보기에서 잘 보이는지 확인한다.
`
);

writeFileSync(
  join(outDir, "privacy-policy-draft.md"),
  `# 개인정보처리방침 초안

말랑콩떡 다이어리는 현재 MVP에서 서버 계정, 토스 로그인, 위치, 연락처, 사진첩 권한을 사용하지 않습니다.

## 수집하는 정보

- 사용자가 직접 입력한 일기 문장
- 생성된 말콩이와 배치 정보

## 저장 방식

- 위 정보는 사용자의 기기 브라우저 저장소(localStorage)에만 저장됩니다.
- 운영자는 현재 MVP에서 해당 정보를 서버로 전송하거나 열람하지 않습니다.

## 제3자 제공

- 제3자에게 개인정보를 제공하지 않습니다.

## 보유 및 삭제

- 사용자는 앱 내 초기화 기능으로 로컬 데이터를 삭제할 수 있습니다.
- 브라우저 또는 토스앱의 저장 데이터를 삭제하면 앱 데이터도 삭제될 수 있습니다.

## 문의

- 고객센터 이메일: TODO
`
);

console.log(`Created upload package: ${outDir}`);
