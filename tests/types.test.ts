import { describe, it, expect } from "vitest";
import { Channel } from "../src/types.js";

describe("Channel constants", () => {
  it("should have all expected brain channels", () => {
    expect(Channel.BRAIN_TASK).toBe("brain:task");
    expect(Channel.BRAIN_RESPONSE).toBe("brain:response");
    expect(Channel.BRAIN_THOUGHT).toBe("brain:thought");
    expect(Channel.BRAIN_ACTION).toBe("brain:action");
    expect(Channel.BRAIN_AUDIO).toBe("brain:audio");
  });

  it("should have all expected nerve channels", () => {
    expect(Channel.NERVE_RESULT).toBe("nerve:result");
    expect(Channel.NERVE_QUALIFICATION).toBe("nerve:qualification");
  });

  it("should have all expected system channels", () => {
    expect(Channel.SYSTEM_STATUS).toBe("system:status");
    expect(Channel.SYSTEM_STATS).toBe("system:stats");
    expect(Channel.SYSTEM_KILL).toBe("system:kill");
  });

  it("should have all expected sense channels", () => {
    expect(Channel.SENSE_PEEK).toBe("sense:peek");
    expect(Channel.SENSE_VOICE).toBe("sense:voice");
    expect(Channel.SENSE_IMAGE).toBe("sense:image");
    expect(Channel.SENSE_SIGHT_FRAME).toBe("sense:sight:frame");
    expect(Channel.SENSE_STT_RESULT).toBe("sense:stt:result");
  });
});
