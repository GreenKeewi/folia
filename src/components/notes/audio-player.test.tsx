import { createRef } from "react";
import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import { AudioPlayer } from "./audio-player";

describe("AudioPlayer", () => {
  it("shows a fallback message when audioUrl is null", () => {
    render(<AudioPlayer audioUrl={null} />);
    expect(screen.getByTestId("audio-player-unavailable")).toHaveTextContent(
      "No audio was saved for this note.",
    );
    expect(screen.queryByTestId("audio-player")).not.toBeInTheDocument();
  });

  it("renders an audio element with the given src when audioUrl is present", () => {
    render(<AudioPlayer audioUrl="https://example.com/audio.webm" />);
    const audio = screen.getByTestId("audio-player");
    expect(audio.tagName).toBe("AUDIO");
    expect(audio).toHaveAttribute("src", "https://example.com/audio.webm");
    expect(audio).toHaveAttribute("controls");
  });

  it("forwards the ref to the underlying audio element", () => {
    const ref = createRef<HTMLAudioElement>();
    render(<AudioPlayer audioUrl="https://example.com/audio.webm" ref={ref} />);
    expect(ref.current).toBeInstanceOf(HTMLAudioElement);
  });
});
