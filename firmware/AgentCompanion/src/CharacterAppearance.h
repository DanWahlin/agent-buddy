#pragma once
#include "CharacterPack.h"
#include <cstdint>

namespace copilot {
struct CharacterAppearance {
  uint8_t palette = 0;
  uint8_t accessory = kNoAccessory;
};

const CharacterAppearance& characterAppearance();
bool parseCharacterAppearancePayload(
    const char* text, unsigned& palette, unsigned& accessory);
bool setCharacterAppearance(unsigned palette, unsigned accessory);
void resetCharacterAppearance();
}
