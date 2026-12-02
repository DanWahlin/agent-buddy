#pragma once
#include "CharacterMotion.h"
#include "SpriteStorage.h"
#include <cstddef>
#include <cstdint>

namespace copilot {
class BlobbyAppearanceRenderer {
 public:
  static constexpr size_t kCellSize = 96;
  static constexpr size_t kCellPixels = kCellSize * kCellSize;
  static constexpr size_t kScratchPixels = kCellPixels * 6;

  BlobbyAppearanceRenderer(uint16_t* scratch, InflateSprite inflate)
      : scratch_(scratch), inflate_(inflate) {}

  bool apply(const CharacterPack& pack, const CharacterState& state,
             float effectSeconds, uint16_t* frame);
  void invalidate();
  uint32_t cacheKey(float effectSeconds) const;
  const char* error() const { return error_; }

 private:
  bool loadCells(const CharacterPack& pack, uint8_t accessory, uint8_t column);
  bool decodeCell(const uint8_t* appearance, const uint8_t* record, unsigned cell,
                  uint16_t* color, uint16_t* alpha);
  void draw(const uint16_t* color, const uint16_t* alpha, uint16_t* frame,
            int destinationX, int destinationY, bool mirror, bool backgroundOnly,
            bool skipRotor = false);
  void drawRotor(const uint16_t* color, const uint16_t* alpha, uint16_t* frame,
                 int destinationX, int destinationY, unsigned phase, bool mirror);
  uint16_t* color(unsigned layer) const { return scratch_ + kCellPixels * layer * 2; }
  uint16_t* alpha(unsigned layer) const { return color(layer) + kCellPixels; }

  uint16_t* scratch_;
  InflateSprite inflate_;
  uint8_t cachedAccessory_ = kNoAccessory;
  uint8_t cachedColumn_ = 255;
  const char* error_ = nullptr;
};
}
