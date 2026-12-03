#pragma once

#include "BlobbyAppearanceRenderer.h"
#include "SpriteRenderer.h"
#include <cstdint>

namespace copilot {
// Renders full-frame packs: one complete image per pose and blink level.
class FullFrameRenderer {
 public:
  FullFrameRenderer(uint16_t* scratch, uint16_t* cached, InflateSprite inflate,
                    BlobbyAppearanceRenderer* appearance = nullptr)
      : scratch_(scratch), cached_(cached), inflate_(inflate), appearance_(appearance) {}
  bool render(const SpritePose& pose, float effectSeconds, uint16_t* frame);
  bool render(const CharacterState& state, uint16_t* frame);
  void invalidate();
  const char* error() const { return error_; }

 private:
  // What the cached frame shows. Many poses show the same image, so the key holds the pack data
  // that the image comes from and the look that is drawn over it, not the pose.
  struct CacheKey {
    SpriteBlock block{};
    SpriteBlock blendBlock{};
    uint8_t blinkBlend = 0;
    BlobbyLook look;
  };
  bool decode(const CharacterPack& pack, unsigned blockIndex, uint16_t* output);
  uint16_t* scratch_;
  uint16_t* cached_;
  InflateSprite inflate_;
  BlobbyAppearanceRenderer* appearance_;
  CacheKey cacheKey_;
  bool cacheValid_ = false;
  const char* error_ = nullptr;
};
}
