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
  std::puts("PASS: Blobby palettes and all accessories render, cache and animate");
}
