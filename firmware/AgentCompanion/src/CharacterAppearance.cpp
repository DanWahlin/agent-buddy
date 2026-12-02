#include "CharacterAppearance.h"

namespace copilot {
namespace {
CharacterAppearance selected;
uint32_t version = 1;
}

const CharacterAppearance& characterAppearance() { return selected; }
uint32_t characterAppearanceVersion() { return version; }

bool setCharacterAppearance(uint8_t palette, uint8_t accessory) {
  if (palette >= kAppearancePaletteCount
      || (accessory != kNoAccessory && accessory >= kAppearanceAccessoryCount))
    return false;
  if (selected.palette == palette && selected.accessory == accessory) return true;
  selected = {palette, accessory};
  ++version;
  return true;
}

void resetCharacterAppearance() {
  if (selected.palette == 0 && selected.accessory == kNoAccessory) return;
  selected = {};
  ++version;
}
}
