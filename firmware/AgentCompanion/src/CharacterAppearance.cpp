#include "CharacterAppearance.h"

namespace copilot {
namespace {
CharacterAppearance selected;
}

const CharacterAppearance& characterAppearance() { return selected; }

namespace {
bool parseByte(const char*& text, unsigned& value) {
  if (!text || *text < '0' || *text > '9') return false;
  unsigned parsed = 0;
  do {
    const unsigned digit = static_cast<unsigned>(*text - '0');
    if (parsed > 25 || (parsed == 25 && digit > 5)) return false;
    parsed = parsed * 10 + digit;
    ++text;
  } while (*text >= '0' && *text <= '9');
  value = parsed;
  return true;
}
}

bool parseCharacterAppearancePayload(
    const char* text, unsigned& palette, unsigned& accessory) {
  const char* cursor = text;
  return parseByte(cursor, palette)
      && *cursor++ == ','
      && parseByte(cursor, accessory)
      && *cursor == '\0';
}

bool setCharacterAppearance(unsigned palette, unsigned accessory) {
  if (palette >= kAppearancePaletteCount
      || (accessory != kNoAccessory && accessory >= kAppearanceAccessoryCount))
    return false;
  selected = {static_cast<uint8_t>(palette), static_cast<uint8_t>(accessory)};
  return true;
}

void resetCharacterAppearance() { selected = {}; }
}
