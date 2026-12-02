import { expect, test } from "bun:test";
import { saveCampaign } from "./campaigns";

const schema = saveCampaign["~orpc"].inputSchemas[0];
const campaign = {
  name: "Кампания",
  channel: "vk_ads",
  utmSource: "",
  utmCampaign: "",
  notes: "",
};

test.each([undefined, "existing-campaign"])(
  "VK campaign rejects a Direct link on save (id: %s)",
  (id) => {
    for (const directCampaignIds of ["123", " 123 ", "123, 456"]) {
      const result = schema.safeParse({ ...campaign, id, directCampaignIds });
      expect(result.success).toBe(false);
      if (!result.success) {
        expect(result.error.issues[0]?.path).toEqual(["directCampaignIds"]);
      }
    }
  },
);

test.each([undefined, "", "   "])(
  "VK campaign accepts an absent or empty Direct link (%j)",
  (directCampaignIds) => {
    expect(schema.safeParse({ ...campaign, directCampaignIds }).success).toBe(
      true,
    );
  },
);

test.each([
  "yandex_direct",
  "telegram",
  "avito",
  "bloggers",
  "social",
  "other",
])("Direct link validation for %s is preserved", (channel) => {
  expect(
    schema.parse({
      ...campaign,
      channel,
      directCampaignIds: " 123, 456; 123 ",
    }),
  ).toMatchObject({ directCampaignIds: [123, 456] });
  for (const directCampaignIds of [
    "abc",
    "1234567890123456",
    "0",
    "123 x 456",
  ]) {
    expect(
      schema.safeParse({ ...campaign, channel, directCampaignIds }).success,
    ).toBe(false);
  }
});
