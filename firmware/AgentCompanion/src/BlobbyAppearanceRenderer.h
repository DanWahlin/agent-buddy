#pragma once
#include "CharacterMotion.h"
#include "SpriteStorage.h"
#include <cstddef>
#include <cstdint>

namespace copilot {
// What Blobby's look draws over one pose: the palette, and where the accessory sits. Poses with
// equal looks get the same pixels over the same image, so the full-frame cache can share them.
struct BlobbyLook {
  uint8_t palette = 0;
  bool alternateShadow = false;
  uint8_t accessory = kNoAccessory;
  uint8_t column = 0;
  uint8_t rigFlags = 0;
  bool mirrorFacing = false;
  uint16_t headX = 0, headY = 0, eyeX = 0, eyeY = 0;
};

inline bool operator==(const BlobbyLook& a, const BlobbyLook& b) {
  return a.palette == b.palette && a.alternateShadow == b.alternateShadow
      && a.accessory == b.accessory && a.column == b.column && a.rigFlags == b.rigFlags
      && a.mirrorFacing == b.mirrorFacing && a.headX == b.headX && a.headY == b.headY
      && a.eyeX == b.eyeX && a.eyeY == b.eyeY;
}

class BlobbyAppearanceRenderer {
 public:
  static constexpr size_t kCellSize = 96;
  static constexpr size_t kCellPixels = kCellSize * kCellSize;
  static constexpr size_t kScratchPixels = kCellPixels * 6;

  BlobbyAppearanceRenderer(uint16_t* scratch, InflateSprite inflate)
      : scratch_(scratch), inflate_(inflate) {}

  // The current appearance's look for a valid pose; the default look for other characters.
  BlobbyLook look(const CharacterPack& pack, const CharacterState& state) const;
  bool apply(const CharacterPack& pack, const BlobbyLook& look, uint16_t* frame);
  void invalidate();
  const char* error() const { return error_; }

 private:
  bool loadCells(const CharacterPack& pack, uint8_t accessory, uint8_t column);
  bool decodeCell(const uint8_t* appearance, const uint8_t* record, unsigned cell,
                  uint16_t* color, uint16_t* alpha);
  void draw(const uint16_t* color, const uint16_t* alpha, uint16_t* frame,
            int destinationX, int destinationY, bool mirror, bool backgroundOnly);
  uint16_t* color(unsigned layer) const { return scratch_ + kCellPixels * layer * 2; }
  uint16_t* alpha(unsigned layer) const { return color(layer) + kCellPixels; }

  uint16_t* scratch_;
  InflateSprite inflate_;
  uint8_t cachedAccessory_ = kNoAccessory;
  uint8_t cachedColumn_ = 255;
  const char* error_ = nullptr;
};
}
