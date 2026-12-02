#pragma once
#include "CharacterPack.h"
#include <cstdint>

namespace copilot {
struct CharacterAppearance {
  uint8_t palette = 0;
  uint8_t accessory = kNoAccessory;
};

const CharacterAppearance& characterAppearance();
uint32_t characterAppearanceVersion();
bool setCharacterAppearance(uint8_t palette, uint8_t accessory);
void resetCharacterAppearance();
}
