#include "../firmware/AgentCompanion/src/CharacterAppearance.h"
#include "../firmware/AgentCompanion/src/FullFrameRenderer.h"
#include "../firmware/AgentCompanion/src/SpriteStorage.h"
#include "../tools/HostSpriteInflate.h"
#include <cassert>
#include <cstdint>
#include <cstdio>
#include <cstring>
#include <unordered_set>
#include <vector>

extern "C" const uint8_t kBlobbyPack[], kBlobbyPackEnd[];

namespace {
unsigned decodes = 0;

bool countDecode(uint8_t* output, size_t outputSize, const uint8_t* input, size_t inputSize,
                 size_t width, size_t stride) {
  ++decodes;
  return inflateSpriteHost(output, outputSize, input, inputSize, width, stride);
}
}

int main() {
  using namespace copilot;
  assert(loadCharacterPack(kBlobbyPack, kBlobbyPackEnd - kBlobbyPack));
  assert(characterPack()->appearance.bytes);
  std::vector<uint16_t> scratch(kCharacterFrameWidth * kFrameHeight);
  std::vector<uint16_t> cached(kCharacterFrameWidth * kCharacterFrameHeight);
  std::vector<uint16_t> cells(BlobbyAppearanceRenderer::kScratchPixels);
  std::vector<uint16_t> frame(cached.size()), previous(cached.size());
  BlobbyAppearanceRenderer appearance(cells.data(), inflateSpriteHost);
  FullFrameRenderer renderer(scratch.data(), cached.data(), inflateSpriteHost, &appearance);
  CharacterState state;
  assert(setCharacterAppearance(0, kNoAccessory));
  assert(renderer.render(state, frame.data()));
  previous = frame;
  assert(setCharacterAppearance(1, kNoAccessory));
  assert(renderer.render(state, frame.data()));
  assert(frame != previous);

  std::unordered_set<uint64_t> frames;
  auto hash = [&] {
    uint64_t value = 1469598103934665603ULL;
    for (uint16_t pixel : frame)
      value = (value ^ pixel) * 1099511628211ULL;
    frames.insert(value);
  };
  for (uint8_t palette = 0; palette < 2; ++palette) {
    assert(setCharacterAppearance(palette, kNoAccessory));
    assert(renderer.render(state, frame.data()));
    hash();
    for (uint8_t accessory = 0; accessory < kAppearanceAccessoryCount; ++accessory) {
      assert(setCharacterAppearance(palette, accessory));
      assert(renderer.render(state, frame.data()));
      hash();
    }
  }
  assert(frames.size() > 30);

  unsigned palette, accessory;
  assert(parseCharacterAppearancePayload("1,255", palette, accessory));
  assert(palette == 1 && accessory == 255);
  assert(!parseCharacterAppearancePayload("256,0", palette, accessory));
  assert(!parseCharacterAppearancePayload("0,4294967296", palette, accessory));
  assert(!parseCharacterAppearancePayload("-1,0", palette, accessory));
  assert(!parseCharacterAppearancePayload("1,0x", palette, accessory));

  assert(setCharacterAppearance(0, 8));
  state.effectSeconds = 0;
  assert(renderer.render(state, frame.data()));
  previous = frame;
  state.effectSeconds = .09f;
  assert(renderer.render(state, frame.data()));
  assert(frame == previous);

  assert(!setCharacterAppearance(256, kNoAccessory));
  assert(!setCharacterAppearance(0, 256));
  assert(!setCharacterAppearance(2, kNoAccessory));
  assert(!setCharacterAppearance(0, kAppearanceAccessoryCount));

  // Many poses show the same image. The cache follows the pack's data and the look drawn over it,
  // so those poses share one decode, and a hat that sits elsewhere is drawn again.
  const CharacterPack& pack = *characterPack();
  auto block = [&](unsigned direction, unsigned index) {
    return pack.blocks[(direction * kSpriteSteps + index) * kSpriteBlinkLevels];
  };
  auto rig = [&](unsigned direction, unsigned index) {
    return pack.appearance.rig + (direction * kSpriteSteps + index) * kAppearanceRigRecordBytes;
  };
  auto pose = [](unsigned direction, unsigned index, CharacterMode mode = CharacterMode::Idle) {
    CharacterState result;
    result.pose = {static_cast<uint8_t>(direction), static_cast<uint8_t>(index), 0, 0};
    result.mode = result.requestedMode = mode;
    return result;
  };
  int sameRig[2] = {-1, -1}, movedRig[2] = {-1, -1}, eyes = -1;
  for (unsigned direction = 0; direction < kSpriteDirections; ++direction) {
    for (unsigned index = 1; index < kSpriteSteps; ++index) {
      const SpriteBlock a = block(direction, 0), b = block(direction, index);
      if (a.offset != b.offset || a.size != b.size) continue;
      const bool rigsMatch = std::memcmp(rig(direction, 0), rig(direction, index), 10) == 0;
      int* found = rigsMatch ? sameRig : movedRig;
      if (found[0] < 0) {
        found[0] = static_cast<int>(direction);
        found[1] = static_cast<int>(index);
      }
    }
    if (eyes < 0 && (rig(direction, 0)[9] & 2)) eyes = static_cast<int>(direction);
  }
  assert(sameRig[0] >= 0 && movedRig[0] >= 0 && eyes >= 0);
  BlobbyAppearanceRenderer counted(cells.data(), inflateSpriteHost);
  FullFrameRenderer sharing(scratch.data(), cached.data(), countDecode, &counted);
  for (uint8_t accessory : {kNoAccessory, static_cast<uint8_t>(8)}) {
    assert(setCharacterAppearance(1, accessory));
    decodes = 0;
    assert(sharing.render(pose(sameRig[0], 0), frame.data()));
    assert(sharing.render(pose(sameRig[0], sameRig[1]), frame.data()));
    assert(decodes == 1);
  }
  assert(sharing.render(pose(movedRig[0], 0), frame.data()));
  previous = frame;
  decodes = 0;
  assert(sharing.render(pose(movedRig[0], movedRig[1]), frame.data()));
  assert(decodes == 1 && frame != previous);

  // Asleep, the monocle of the Grand Top Hat goes away even when the image stays the same.
  assert(setCharacterAppearance(0, 1));
  assert(sharing.render(pose(eyes, 0), frame.data()));
  previous = frame;
  assert(sharing.render(pose(eyes, 0, CharacterMode::Sleep), frame.data()));
  std::vector<uint16_t> freshScratch(scratch.size()), freshCached(cached.size()), freshCells(cells.size());
  std::vector<uint16_t> fresh(frame.size());
  BlobbyAppearanceRenderer freshAppearance(freshCells.data(), inflateSpriteHost);
  FullFrameRenderer freshRenderer(freshScratch.data(), freshCached.data(), inflateSpriteHost,
                                  &freshAppearance);
  assert(freshRenderer.render(pose(eyes, 0, CharacterMode::Sleep), fresh.data()));
  assert(frame != previous && frame == fresh);
  std::puts("PASS: Blobby palettes and all accessories render, cache and animate");
}
