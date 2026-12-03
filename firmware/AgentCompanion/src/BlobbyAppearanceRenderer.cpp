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
constexpr int kScale = 3;
constexpr int kArtTop = (kCharacterFrameHeight - kFrameHeight) / 2;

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

bool leftFacing(uint8_t direction) {
  return direction == 1 || direction == 5 || direction == 7;
}

bool blockWithin(uint32_t appearanceBytes, uint32_t offset, uint32_t bytes) {
  return bytes && offset <= appearanceBytes && bytes <= appearanceBytes - offset;
}

// Insiders turns Stable's three body colours teal. Only the art rows hold pack pixels (the full-frame
// renderer clears the rows above and below), and most pixels are black, so pairs of black are skipped.
void recolorInsiders(uint16_t* frame, bool alternateShadow) {
  const uint16_t from[] = {wireColor(0x23, 0xa8, 0xf2), wireColor(0x00, 0x77, 0xb8),
                           wireColor(0x00, 0x4e, 0x7c)};
  const uint16_t to[] = {wireColor(0x24, 0xbf, 0xa5), wireColor(0x00, 0x9a, 0x7c),
                         alternateShadow ? wireColor(0x00, 0x64, 0x51) : wireColor(0x00, 0x45, 0x38)};
  constexpr size_t kArtPixels = static_cast<size_t>(kCharacterFrameWidth) * kFrameHeight;
  static_assert(kArtPixels % 2 == 0 && (kArtTop * kCharacterFrameWidth) % 2 == 0,
                "The art is read two pixels at a time.");
  uint16_t* art = frame + kArtTop * kCharacterFrameWidth;
  for (size_t pixel = 0; pixel < kArtPixels; pixel += 2) {
    uint32_t pair;
    std::memcpy(&pair, art + pixel, sizeof(pair));
    if (!pair) continue;
    for (size_t at = pixel; at < pixel + 2; ++at) {
      const uint16_t value = art[at];
      if (value == from[0]) art[at] = to[0];
      else if (value == from[1]) art[at] = to[1];
      else if (value == from[2]) art[at] = to[2];
    }
  }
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
                                     bool mirror, bool backgroundOnly) {
  for (int sourceY = 0; sourceY < static_cast<int>(kCellSize); ++sourceY) {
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

BlobbyLook BlobbyAppearanceRenderer::look(const CharacterPack& pack,
                                          const CharacterState& state) const {
  BlobbyLook look;
  if (std::strcmp(pack.header.id, "blobby") != 0 || !pack.appearance.bytes) return look;
  const CharacterAppearance& appearance = characterAppearance();
  look.palette = appearance.palette;
  look.alternateShadow = appearance.palette == 1 && state.pose.direction == 11;
  look.accessory = appearance.accessory;
  if (appearance.accessory == kNoAccessory || state.pose.direction >= kSpriteDirections
      || state.pose.index >= kSpriteSteps) return look;
  const size_t rigIndex = state.pose.direction * kSpriteSteps + state.pose.index;
  const uint8_t* rig = pack.appearance.rig + rigIndex * kAppearanceRigRecordBytes;
  look.headX = read16(rig, 0);
  look.headY = read16(rig, 2);
  look.eyeX = read16(rig, 4);
  look.eyeY = read16(rig, 6);
  look.column = rig[8];
  look.rigFlags = rig[9];
  if (state.mode == CharacterMode::Sleep) {
    look.column = 1;
    look.rigFlags &= static_cast<uint8_t>(~kRigEye);
  }
  look.mirrorFacing = leftFacing(state.pose.direction);
  return look;
}

bool BlobbyAppearanceRenderer::apply(const CharacterPack& pack, const BlobbyLook& look,
                                      uint16_t* frame) {
  error_ = nullptr;
  if (std::strcmp(pack.header.id, "blobby") != 0 || !pack.appearance.bytes) return true;
  if (look.palette == 1) recolorInsiders(frame, look.alternateShadow);
  if (look.accessory == kNoAccessory) return true;
  if (look.accessory >= kAppearanceAccessoryCount) {
    error_ = "Blobby appearance selection is invalid.";
    return false;
  }
  const uint8_t* record = pack.appearance.accessories
      + look.accessory * kAppearanceAccessoryRecordBytes;
  const uint8_t accessoryFlags = record[58];
  if (!loadCells(pack, look.accessory, look.column)) return false;

  const bool mirrorHead = look.mirrorFacing != !!(look.rigFlags & kRigMirrorHead);
  const int pivotY = look.column == 3 ? 80 : 40;
  const int destinationX = static_cast<int>(look.headX) - 48 * kScale;
  const int destinationY = static_cast<int>(look.headY) - pivotY * kScale;
  if (look.rigFlags & kRigHead) {
    if (accessoryFlags & kCoversAntennae) {
      const int clearX = static_cast<int>(look.headX) - 32 * kScale;
      const int clearY = kArtTop + static_cast<int>(look.headY) - 48 * kScale;
      for (int y = std::max(0, clearY); y < std::min(kCharacterFrameHeight, clearY + 120); ++y)
        for (int x = std::max(0, clearX); x < std::min(kCharacterFrameWidth, clearX + 192); ++x)
          frame[y * kCharacterFrameWidth + x] = 0;
    }
    draw(color(0), alpha(0), frame, destinationX, destinationY, mirrorHead,
         true);
    draw(color(1), alpha(1), frame, destinationX, destinationY, mirrorHead,
         false);
  }
  if ((look.rigFlags & kRigEye) && (read16(record, 56) == 96)) {
    const bool mirrorEye = look.mirrorFacing && (accessoryFlags & kEyeMirrors);
    const int eyeOffsetX = look.mirrorFacing && !(accessoryFlags & kEyeMirrors) ? 16 * kScale : 0;
    draw(color(2), alpha(2), frame, static_cast<int>(look.eyeX) - eyeOffsetX,
         static_cast<int>(look.eyeY), mirrorEye, false);
  }
  return true;
}

void BlobbyAppearanceRenderer::invalidate() {
  cachedAccessory_ = kNoAccessory;
  cachedColumn_ = 255;
}
}
