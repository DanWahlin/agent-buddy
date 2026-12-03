#include "CharacterPack.h"
#include <cmath>
#include <cstring>

namespace copilot {
namespace {
constexpr char kMagic[4] = {'A', 'C', 'P', 'K'};
constexpr uint16_t kFormatVersion = 1;
constexpr char kAppearanceMagic[4] = {'A', 'C', 'A', 'P'};
constexpr char kAppearanceDataMagic[4] = {'B', 'L', 'E', 'X'};
constexpr uint16_t kAppearanceVersion = 1;
constexpr uint32_t kAppearanceHeaderBytes = 30;
constexpr uint32_t kAppearanceRigBytes =
    kAppearanceRigCount * kAppearanceRigRecordBytes;
constexpr uint32_t kAppearanceTableBytes =
    kAppearanceAccessoryCount * kAppearanceAccessoryRecordBytes;
constexpr uint32_t kAppearanceAccessoryPrefixBytes = 68;
constexpr uint32_t kAppearanceAccessoryBlocks = 12;

uint16_t read16(const uint8_t* bytes, size_t offset) {
  return static_cast<uint16_t>(bytes[offset] | bytes[offset + 1] << 8);
}

uint32_t read32(const uint8_t* bytes, size_t offset) {
  return static_cast<uint32_t>(read16(bytes, offset))
      | static_cast<uint32_t>(read16(bytes, offset + 2)) << 16;
}

bool readText(const uint8_t* source, size_t capacity, char* output, bool identifier) {
  size_t length = 0;
  while (length < capacity && source[length]) ++length;
  if (!length) return false;
  for (size_t i = 0; i < capacity; ++i) {
    const uint8_t value = source[i];
    if (i >= length) {
      if (value) return false;
      continue;
    }
    const bool allowed = identifier
        ? (value >= 'a' && value <= 'z') || (value >= '0' && value <= '9')
          || (value == '-' && i > 0)
        : value >= 32 && value < 127;
    if (!allowed) return false;
    output[i] = static_cast<char>(value);
  }
  output[length] = '\0';
  return true;
}

bool within(const SpriteBlock& block, uint32_t dataBytes, bool required) {
  if (required && !block.size) return false;
  return block.offset <= dataBytes && block.size <= dataBytes - block.offset;
}

bool validByteRange(uint32_t offset, uint32_t bytes, uint32_t available, bool required = true) {
  if (required && !bytes) return false;
  return offset <= available && bytes <= available - offset;
}

bool validAccessoryText(const uint8_t* source, size_t capacity, bool identifier) {
  size_t length = 0;
  while (length < capacity && source[length]) ++length;
  if (!length) return false;
  for (size_t i = 0; i < capacity; ++i) {
    if (i >= length) {
      if (source[i]) return false;
      continue;
    }
    const uint8_t value = source[i];
    if (identifier) {
      if (!((value >= 'a' && value <= 'z') || (value >= '0' && value <= '9')
            || (value == '-' && i > 0))) return false;
    } else if (value < 32 || value >= 127) {
      return false;
    }
  }
  return true;
}
}

const char* parsePackHeader(const uint8_t* bytes, size_t available, size_t maxBytes,
                            PackHeader& header) {
  if (!bytes || available < kPackHeaderBytes) return "Character pack header is incomplete.";
  if (std::memcmp(bytes, kMagic, sizeof(kMagic)) != 0) return "No character pack is installed.";
  if (read16(bytes, 4) != kFormatVersion || read16(bytes, 6) != kPackHeaderBytes)
    return "Character pack format is not supported by this firmware.";
  header = {};
  header.totalBytes = read32(bytes, 8);
  if (header.totalBytes <= kPackHeaderBytes || header.totalBytes > maxBytes)
    return "Character pack size is invalid or exceeds the assets partition.";
  if (bytes[13] != kSpriteDirections || bytes[14] != kSpriteSteps
      || bytes[15] != kSpriteBlinkLevels || read16(bytes, 56) != kSpriteWidth
      || read16(bytes, 58) != kSpriteHeight)
    return "Character pack does not match the firmware animation model.";
  const uint8_t layout = bytes[12];
  if (layout != static_cast<uint8_t>(PackLayout::BasePatch)
      && layout != static_cast<uint8_t>(PackLayout::FullFrame))
    return "Character pack layout is not supported by this firmware.";
  header.layout = static_cast<PackLayout>(layout);
  if (!readText(bytes + 16, 16, header.id, true) || !readText(bytes + 32, 24, header.name, false))
    return "Character pack id or name is invalid.";
  header.baseX = read16(bytes, 60);
  header.baseY = read16(bytes, 62);
  header.baseWidth = read16(bytes, 64);
  header.baseHeight = read16(bytes, 66);
  header.maxPatchPixels = read32(bytes, 68);
  const uint16_t motion = read16(bytes, 72);
  if (motion < 100 || motion > 4000) return "Character pack motion speed is out of range.";
  header.motionSpeed = motion / 1000.0f;
  header.walkDirection = bytes[74];
  header.walkFrames = bytes[75];
  header.walkFirst = bytes[78];
  const uint16_t walkFps = read16(bytes, 76);
  header.walkFps = walkFps / 100.0f;
  if (header.walkDirection != kNoWalkDirection
      && (header.walkDirection >= kSpriteDirections || header.walkFrames < 1
          || header.walkFrames > kSpriteSteps
          || header.walkFirst + header.walkFrames > kSpriteSteps
          || walkFps < 1 || walkFps > 6000))
    return "Character pack walk cycle is invalid.";
  const bool basePatch = header.layout == PackLayout::BasePatch;
  if (basePatch && header.walkDirection != kNoWalkDirection
      && header.walkFirst + header.walkFrames > kSpriteTrackSteps[header.walkDirection])
    return "Character pack walk cycle is invalid.";
  uint16_t expectedOffset = 0;
  for (int direction = 0; direction < 16; ++direction) {
    const uint8_t steps = bytes[80 + direction];
    const uint16_t offset = read16(bytes, 96 + direction * 2);
    const uint8_t expected = direction >= kSpriteDirections ? 0
        : basePatch ? kSpriteTrackSteps[direction] : kSpriteSteps;
    if (steps != expected || offset != (direction < kSpriteDirections ? expectedOffset : 0))
      return "Character pack track layout is not supported by this firmware.";
    expectedOffset = static_cast<uint16_t>(expectedOffset + steps);
  }
  header.frameCount = read32(bytes, 128);
  header.tableOffset = read32(bytes, 132);
  header.tableBytes = read32(bytes, 136);
  header.dataOffset = read32(bytes, 140);
  header.dataBytes = read32(bytes, 144);
  if (header.tableOffset != kPackHeaderBytes || header.dataOffset % 4 || !header.dataBytes
      || header.dataOffset < header.tableOffset
      || header.tableBytes > header.dataOffset - header.tableOffset
      || header.dataOffset > header.totalBytes
      || header.dataBytes != header.totalBytes - header.dataOffset)
    return "Character pack sections are misaligned or overlap.";
  if (basePatch) {
    if (header.frameCount != kSpriteFrameCount
        || header.tableBytes != header.frameCount * sizeof(SpriteFrame))
      return "Base/patch frame table has the wrong size.";
    if (!header.baseWidth || !header.baseHeight || !header.maxPatchPixels
        || header.baseX + header.baseWidth > kSpriteWidth
        || header.baseY + header.baseHeight > kSpriteHeight)
      return "Base/patch frame bounds are invalid.";
  } else if (header.frameCount != kSpriteDirections * kSpriteSteps * kSpriteBlinkLevels
             || header.tableBytes != header.frameCount * sizeof(SpriteBlock)) {
    return "Full-frame block table has the wrong size.";
  }
  std::memcpy(header.sha256, bytes + kPackShaOffset, sizeof(header.sha256));
  if (std::memcmp(bytes + kPackAppearanceOffset, kAppearanceMagic, sizeof(kAppearanceMagic)) == 0) {
    header.appearanceOffset = read32(bytes, kPackAppearanceOffset + 4);
    header.appearanceBytes = read32(bytes, kPackAppearanceOffset + 8);
    if (!header.appearanceBytes || header.appearanceOffset > header.dataBytes
        || header.appearanceBytes > header.dataBytes - header.appearanceOffset)
      return "Character pack appearance extension is outside the pack data.";
  } else if (std::memcmp(bytes + kPackAppearanceOffset, "\0\0\0\0", 4) != 0) {
    return "Character pack appearance extension header is invalid.";
  }
  return nullptr;
}

uint8_t walkIndex(const PackHeader& header, uint8_t direction, uint8_t index, float effectSeconds) {
  if (direction != header.walkDirection) return index;
  return static_cast<uint8_t>(header.walkFirst
      + static_cast<unsigned>(std::fmod(effectSeconds * header.walkFps, header.walkFrames)));
}

const char* bindCharacterPack(const uint8_t* bytes, size_t size, size_t maxBytes,
                              CharacterPack& pack) {
  pack = {};
  if (const char* error = parsePackHeader(bytes, size, maxBytes, pack.header)) return error;
  const PackHeader& header = pack.header;
  if (header.totalBytes != size) return "Character pack is truncated.";
  if (reinterpret_cast<uintptr_t>(bytes) % 4) return "Character pack is not 4-byte aligned.";
  pack.data = bytes + header.dataOffset;
  if (header.layout == PackLayout::BasePatch) {
    pack.frames = reinterpret_cast<const SpriteFrame*>(bytes + header.tableOffset);
    for (uint32_t i = 0; i < header.frameCount; ++i) {
      const SpriteFrame& frame = pack.frames[i];
      const bool patched = frame.patchWidth != 0;
      if ((frame.patchWidth == 0) != (frame.patchHeight == 0)
          || frame.patchX + frame.patchWidth > kSpriteWidth
          || frame.patchY + frame.patchHeight > kSpriteHeight
          || static_cast<uint32_t>(frame.patchWidth) * frame.patchHeight > header.maxPatchPixels
          || !within(frame.base, header.dataBytes, true))
        return "Character pack frame bounds are invalid.";
      for (const SpriteBlock& blink : frame.blinks) {
        if (!within(blink, header.dataBytes, patched))
          return "Character pack blink data is out of bounds.";
      }
    }
  } else {
    pack.blocks = reinterpret_cast<const SpriteBlock*>(bytes + header.tableOffset);
    for (uint32_t i = 0; i < header.frameCount; ++i) {
      if (!within(pack.blocks[i], header.dataBytes, true))
        return "Character pack frame data is out of bounds.";
    }
  }
  if (header.appearanceBytes) {
    const uint8_t* appearance = pack.data + header.appearanceOffset;
    if (header.appearanceBytes < kAppearanceHeaderBytes
        || std::memcmp(appearance, kAppearanceDataMagic, sizeof(kAppearanceDataMagic)) != 0
        || read16(appearance, 4) != kAppearanceVersion
        || read16(appearance, 6) != kAppearanceAccessoryCount
        || read16(appearance, 8) != kAppearancePaletteCount
        || read32(appearance, 10) != kAppearanceRigCount)
      return "Character pack appearance extension metadata is invalid.";
    const uint32_t tableOffset = read32(appearance, 14);
    const uint32_t tableBytes = read32(appearance, 18);
    const uint32_t rigOffset = read32(appearance, 22);
    const uint32_t rigBytes = read32(appearance, 26);
    if (tableOffset != kAppearanceHeaderBytes || tableBytes != kAppearanceTableBytes
        || rigOffset != tableOffset + tableBytes || rigBytes != kAppearanceRigBytes
        || rigOffset > header.appearanceBytes
        || rigBytes > header.appearanceBytes - rigOffset)
      return "Character pack appearance extension sections are invalid.";
    for (unsigned accessory = 0; accessory < kAppearanceAccessoryCount; ++accessory) {
      const uint8_t* record =
          appearance + tableOffset + accessory * kAppearanceAccessoryRecordBytes;
      if (!validAccessoryText(record, 24, true)
          || !validAccessoryText(record + 24, 32, false)
          || read16(record, 56) != 96 || (record[58] & ~7) || record[59])
        return "Character pack appearance accessory metadata is invalid.";
      const uint32_t thumbnailOffset = read32(record, 60);
      const uint32_t thumbnailBytes = read32(record, 64);
      const uint8_t png[] = {0x89, 'P', 'N', 'G', 0x0d, 0x0a, 0x1a, 0x0a};
      if (!validByteRange(thumbnailOffset, thumbnailBytes, header.appearanceBytes)
          || thumbnailBytes < sizeof(png)
          || std::memcmp(appearance + thumbnailOffset, png, sizeof(png)) != 0)
        return "Character pack appearance thumbnail is invalid.";
      for (unsigned block = 0; block < kAppearanceAccessoryBlocks; ++block) {
        const uint32_t field = kAppearanceAccessoryPrefixBytes + block * 16;
        if (!validByteRange(read32(record, field), read32(record, field + 4),
                            header.appearanceBytes)
            || !validByteRange(read32(record, field + 8), read32(record, field + 12),
                               header.appearanceBytes))
          return "Character pack appearance accessory block is outside the extension.";
      }
    }
    for (unsigned frame = 0; frame < kAppearanceRigCount; ++frame) {
      const uint8_t* rig = appearance + rigOffset + frame * kAppearanceRigRecordBytes;
      if (read16(rig, 0) > kSpriteWidth || read16(rig, 2) > kSpriteHeight
          || read16(rig, 4) > kSpriteWidth || read16(rig, 6) > kSpriteHeight
          || rig[8] > 3 || (rig[9] & ~15) || rig[10] || rig[11])
        return "Character pack appearance rig is invalid.";
    }
    pack.appearance = {appearance, appearance + tableOffset, appearance + rigOffset};
  }
  return nullptr;
}
}
