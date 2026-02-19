declare module 'sentiment' {
  class Sentiment {
    analyze(text: string): { score: number; comparative: number; tokens: string[]; words: string[]; negative: string[]; positive: string[] };
  }
  export = Sentiment;
}
