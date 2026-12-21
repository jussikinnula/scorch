import { describe, expect, it } from "vitest";

import { hasRefusedWord } from "./wordFilter";

describe("the word filter of the public online games", () => {
  it("refuses a listed word, whatever the size of its letters", () => {
    for (const text of ["shit", "Shit", "SHIT", "you are a bitch", "Fuck you!", "Paska peli", "VITTU"]) {
      expect(hasRefusedWord(text), text).toBe(true);
    }
  });

  it("refuses a listed word among other signs", () => {
    for (const text of ["(shit)", "shit!!!", "what a...shit", "xX_cunt_Xx", "paska-peli"]) {
      expect(hasRefusedWord(text), text).toBe(true);
    }
  });

  it("sees through spaces and dots between the letters", () => {
    for (const text of ["s h i t", "s.h.i.t", "f u c k you", "f-u-c-k", "f_u_c_k", "you c.u.n.t", "v i t t u"]) {
      expect(hasRefusedWord(text), text).toBe(true);
    }
  });

  it("sees through digits and signs for letters", () => {
    for (const text of [
      "sh1t",
      "5hit",
      "$hit",
      "sh!t",
      "fuck3r",
      "b1tch",
      "a55hole",
      "@sshole",
      "n1gg3r",
      "pa5ka",
      "v1ttu"
    ]) {
      expect(hasRefusedWord(text), text).toBe(true);
    }
  });

  it("sees through a letter written many times", () => {
    for (const text of ["shiiiit", "fuuuuck", "biiitch", "paaaska", "vittttu"]) {
      expect(hasRefusedWord(text), text).toBe(true);
    }
  });

  it("sees through accents", () => {
    for (const text of ["shít", "fück", "kyrpä", "kyrvän"]) {
      expect(hasRefusedWord(text), text).toBe(true);
    }
  });

  it("refuses the forms of a word whose ending changes", () => {
    for (const text of [
      "fucker",
      "fucking",
      "motherfucker",
      "cunts",
      "paskaa",
      "vitun",
      "vittuun",
      "huorat",
      "mulkut"
    ]) {
      expect(hasRefusedWord(text), text).toBe(true);
    }
  });

  it("lets through innocent words that hold a listed one", () => {
    const innocent = [
      // English
      "Scunthorpe",
      "shiitake",
      "Mitsubishi",
      "grape",
      "drapes",
      "therapist",
      "fire retardant",
      "pussycat",
      "class",
      "assassin",
      "Niger",
      "Nigeria",
      "snigger",
      "spice",
      "fagotti",
      "skyscraper",
      // Finnish
      "sovittu",
      "sovitun",
      "ravittu",
      "ravitut",
      "runko",
      "pilli",
      "mulkoilla"
    ];
    for (const text of innocent) expect(hasRefusedWord(text), text).toBe(false);
  });

  it("lets through what players say in a game", () => {
    const said = [
      "Nice shot!",
      "I will destroy you",
      "Kill them all",
      "Damn, missed",
      "Perkele!",
      "gg",
      "Player 1",
      "T-34",
      "100 % power",
      "a b",
      "U S A",
      "o k",
      "Hyvä laukaus!",
      "Ämpäri"
    ];
    for (const text of said) expect(hasRefusedWord(text), text).toBe(false);
  });

  it("does not put the letters of two words together", () => {
    // Only letters written one by one are read as one word
    for (const text of ["push it", "fu ck", "if u c king"]) expect(hasRefusedWord(text), text).toBe(false);
  });
});
