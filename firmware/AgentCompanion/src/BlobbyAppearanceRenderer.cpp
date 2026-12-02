#include "BlobbyAppearanceRenderer.h"
#include "CharacterAppearance.h"
#include "Config.h"
#include <algorithm>
#include <cmath>
#include <cstring>

namespace copilot {
namespace {
constexpr uint8_t kRigHead = 1;
constexpr uint8_t kRigEye = 2;
constexpr uint8_t kRigMirrorHead = 4;
constexpr uint8_t kCoversAntennae = 1;
constexpr uint8_t kEyeMirrors = 2;
constexpr uint8_t kAnimatedPropeller = 4;
constexpr int kScale = 3;
constexpr int kArtTop = (kCharacterFrameHeight - kFrameHeight) / 2;
constexpr int kRotorTop = 8;
constexpr int kRotorHeight = 8;

uint16_t read16(const uint8_t* data, size_t offset) {
  return static_cast<uint16_t>(data[offset] | data[offset + 1] << 8);
}

uint32_t read32(const uint8_t* data, size_t offset) {
  return static_cast<uint32_t>(read16(data, offset))
      | static_cast<uint32_t>(read16(data, offset + 2)) << 16;
}

uint16_t wireColor(uint8_t red, uint8_t green, uint8_t blue) {
  const uint16_t rgb = static_cast<uint16_t>(
      (red >> 3) << 11 | (green >> 2) << 5 | blue >> 3);
  return static_cast<uint16_t>((rgb >> 8) | (rgb << 8));
}

struct ColorMap {
  uint16_t from;
  uint16_t to;
};

bool leftFacing(uint8_t direction) {
  return direction == 1 || direction == 5 || direction == 7;
}

bool blockWithin(uint32_t appearanceBytes, uint32_t offset, uint32_t bytes) {
  return bytes && offset <= appearanceBytes && bytes <= appearanceBytes - offset;
}
}

bool BlobbyAppearanceRenderer::decodeCell(const uint8_t* appearance,
                                          const uint8_t* record, unsigned cell,
                                          uint16_t* color, uint16_t* alpha) {
  const uint32_t appearanceBytes = characterPack()->header.appearanceBytes;
  const uint8_t* fields = record + 68 + cell * 16;
  const uint32_t colorOffset = read32(fields, 0);
  const uint32_t colorBytes = read32(fields, 4);
  const uint32_t alphaOffset = read32(fields, 8);
  const uint32_t alphaBytes = read32(fields, 12);
  if (!blockWithin(appearanceBytes, colorOffset, colorBytes)
      || !blockWithin(appearanceBytes, alphaOffset, alphaBytes)) {
    error_ = "Blobby accessory block is outside the character pack.";
    return false;
  }
  const size_t bytes = kCellPixels * sizeof(uint16_t);
  if (!inflate_(reinterpret_cast<uint8_t*>(color), bytes,
                appearance + colorOffset, colorBytes, kCellSize, kCellSize)
      || !inflate_(reinterpret_cast<uint8_t*>(alpha), bytes,
                   appearance + alphaOffset, alphaBytes, kCellSize, kCellSize)) {
    error_ = "Blobby accessory block decompression failed.";
    return false;
  }
  return true;
}

bool BlobbyAppearanceRenderer::loadCells(const CharacterPack& pack, uint8_t accessory,
                                         uint8_t column) {
  if (cachedAccessory_ == accessory && cachedColumn_ == column) return true;
  cachedAccessory_ = kNoAccessory;
  cachedColumn_ = 255;
  if (!scratch_ || !inflate_ || !pack.appearance.bytes
      || accessory >= kAppearanceAccessoryCount) {
    error_ = "Blobby accessory renderer is not initialized.";
    return false;
  }
  const uint8_t* record = pack.appearance.accessories
      + accessory * kAppearanceAccessoryRecordBytes;
  for (unsigned layer = 0; layer < 3; ++layer) {
    const unsigned cell = layer * 4 + column;
    if (!decodeCell(pack.appearance.bytes, record, cell, color(layer), alpha(layer)))
      return false;
  }
  cachedAccessory_ = accessory;
  cachedColumn_ = column;
  return true;
}

void BlobbyAppearanceRenderer::draw(const uint16_t* color, const uint16_t* alpha,
                                     uint16_t* frame, int destinationX, int destinationY,
                                     bool mirror, bool backgroundOnly, bool skipRotor) {
  for (int sourceY = 0; sourceY < static_cast<int>(kCellSize); ++sourceY) {
    if (skipRotor && sourceY >= kRotorTop && sourceY < kRotorTop + kRotorHeight) continue;
    for (int sourceX = 0; sourceX < static_cast<int>(kCellSize); ++sourceX) {
      const size_t source = sourceY * kCellSize + sourceX;
      if (!alpha[source]) continue;
      int x = destinationX + sourceX * kScale;
      if (mirror) x = kCharacterFrameWidth - (x + kScale);
      const int y = kArtTop + destinationY + sourceY * kScale;
      for (int dy = 0; dy < kScale; ++dy) {
        const int targetY = y + dy;
        if (targetY < 0 || targetY >= kCharacterFrameHeight) continue;
        for (int dx = 0; dx < kScale; ++dx) {
          const int targetX = x + dx;
          if (targetX < 0 || targetX >= kCharacterFrameWidth) continue;
          const size_t target = targetY * kCharacterFrameWidth + targetX;
          if (!backgroundOnly || frame[target] == 0) frame[target] = color[source];
        }
      }
    }
  }
}

void BlobbyAppearanceRenderer::drawRotor(const uint16_t* color, const uint16_t* alpha,
                                          uint16_t* frame, int destinationX,
                                          int destinationY, unsigned phase, bool mirror) {
  for (int sourceY = kRotorTop; sourceY < kRotorTop + kRotorHeight; ++sourceY) {
    for (int sourceX = 0; sourceX < static_cast<int>(kCellSize); ++sourceX) {
      const size_t source = sourceY * kCellSize + sourceX;
      if (!alpha[source]) continue;
      const int centerX = kCellSize / 2;
      const int centerY = kRotorTop + kRotorHeight / 2;
      int dx = sourceX - centerX, dy = sourceY - centerY;
      for (unsigned turn = 0; turn < phase; ++turn) {
        const int nextX = -dy;
        dy = dx;
        dx = nextX;
      }
      int x = destinationX + (centerX + dx) * kScale;
      if (mirror) x = kCharacterFrameWidth - (x + kScale);
      const int y = kArtTop + destinationY + (centerY + dy) * kScale;
      for (int blockY = 0; blockY < kScale; ++blockY) {
        const int targetY = y + blockY;
        if (targetY < 0 || targetY >= kCharacterFrameHeight) continue;
        for (int blockX = 0; blockX < kScale; ++blockX) {
          const int targetX = x + blockX;
          if (targetX < 0 || targetX >= kCharacterFrameWidth) continue;
          frame[targetY * kCharacterFrameWidth + targetX] = color[source];
        }
      }
    }
  }
}

bool BlobbyAppearanceRenderer::apply(const CharacterPack& pack, const CharacterState& state,
                                      float effectSeconds, uint16_t* frame) {
  error_ = nullptr;
  if (std::strcmp(pack.header.id, "blobby") != 0 || !pack.appearance.bytes) return true;
  const CharacterAppearance& appearance = characterAppearance();
  if (appearance.palette == 1) {
    const uint16_t shadow = state.pose.direction == 11
        ? wireColor(0x00, 0x64, 0x51) : wireColor(0x00, 0x45, 0x38);
    const ColorMap palette[] = {
        {wireColor(0x23, 0xa8, 0xf2), wireColor(0x24, 0xbf, 0xa5)},
        {wireColor(0x00, 0x77, 0xb8), wireColor(0x00, 0x9a, 0x7c)},
        {wireColor(0x00, 0x4e, 0x7c), shadow},
    };
    const size_t pixels = kCharacterFrameWidth * kCharacterFrameHeight;
    for (size_t pixel = 0; pixel < pixels; ++pixel) {
      for (const ColorMap& color : palette) {
        if (frame[pixel] == color.from) {
          frame[pixel] = color.to;
          break;
        }
      }
    }
  }
  if (appearance.accessory == kNoAccessory) return true;
  if (appearance.accessory >= kAppearanceAccessoryCount || state.pose.direction >= kSpriteDirections
      || state.pose.index >= kSpriteSteps) {
    error_ = "Blobby appearance selection is invalid.";
    return false;
  }
  const size_t rigIndex = state.pose.direction * kSpriteSteps + state.pose.index;
  const uint8_t* rig = pack.appearance.rig + rigIndex * kAppearanceRigRecordBytes;
  uint16_t headX = read16(rig, 0);
  uint16_t headY = read16(rig, 2);
  uint16_t eyeX = read16(rig, 4);
  uint16_t eyeY = read16(rig, 6);
  uint8_t column = rig[8];
  uint8_t rigFlags = rig[9];
  if (state.mode == CharacterMode::Sleep) {
    column = 1;
    rigFlags &= static_cast<uint8_t>(~kRigEye);
  }
  const uint8_t* record = pack.appearance.accessories
      + appearance.accessory * kAppearanceAccessoryRecordBytes;
  const uint8_t accessoryFlags = record[58];
  if (!loadCells(pack, appearance.accessory, column)) return false;

  bool mirrorFacing = leftFacing(state.pose.direction);
  bool mirrorHead = mirrorFacing != !!(rigFlags & kRigMirrorHead);
  const int pivotY = column == 3 ? 80 : 40;
  const int destinationX = static_cast<int>(headX) - 48 * kScale;
  const int destinationY = static_cast<int>(headY) - pivotY * kScale;
  if (rigFlags & kRigHead) {
    if (accessoryFlags & kCoversAntennae) {
      const int clearX = static_cast<int>(headX) - 32 * kScale;
      const int clearY = kArtTop + static_cast<int>(headY) - 48 * kScale;
      for (int y = std::max(0, clearY); y < std::min(kCharacterFrameHeight, clearY + 120); ++y)
        for (int x = std::max(0, clearX); x < std::min(kCharacterFrameWidth, clearX + 192); ++x)
          frame[y * kCharacterFrameWidth + x] = 0;
    }
    draw(color(0), alpha(0), frame, destinationX, destinationY, mirrorHead,
         true, false);
    const bool propeller = accessoryFlags & kAnimatedPropeller;
    draw(color(1), alpha(1), frame, destinationX, destinationY, mirrorHead,
         false, propeller);
    if (propeller) {
      const unsigned phase = static_cast<unsigned>(std::floor(effectSeconds * 12.5)) % 4;
      drawRotor(color(1), alpha(1), frame, destinationX, destinationY, phase, mirrorHead);
    }
  }
  if ((rigFlags & kRigEye) && (read16(record, 56) == 96)) {
    const bool mirrorEye = mirrorFacing && (accessoryFlags & kEyeMirrors);
    const int eyeOffsetX = mirrorFacing && !(accessoryFlags & kEyeMirrors) ? 16 * kScale : 0;
    draw(color(2), alpha(2), frame, static_cast<int>(eyeX) - eyeOffsetX,
         static_cast<int>(eyeY), mirrorEye, false, false);
  }
  return true;
}

void BlobbyAppearanceRenderer::invalidate() {
  cachedAccessory_ = kNoAccessory;
  cachedColumn_ = 255;
}

uint32_t BlobbyAppearanceRenderer::cacheKey(float effectSeconds) const {
  const CharacterAppearance& appearance = characterAppearance();
  uint32_t phase = 0;
  if (appearance.accessory != kNoAccessory && characterPack()
      && characterPack()->appearance.bytes) {
    const uint8_t* record = characterPack()->appearance.accessories
        + appearance.accessory * kAppearanceAccessoryRecordBytes;
    if (record[58] & kAnimatedPropeller)
      phase = static_cast<unsigned>(std::floor(effectSeconds * 12.5)) % 4;
  }
  return (characterAppearanceVersion() << 2) | phase;
}
}
