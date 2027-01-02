import { useState, useEffect } from 'react';
import { fontLoader, getFontDisplayName, orderPopularFontsFirst } from '../utils/fontLoader';

export interface FontInfo {
  name: string;
  displayName: string;
  fileName: string;
  path: string;
}

export const useFonts = () => {
  const [fonts, setFonts] = useState<FontInfo[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // public/font의 manifest에는 글꼴별로 파일 한 개만 들어간다.
  const getPublicFontList = async (): Promise<string[]> => {
    // 1) manifest 우선: /public/font/fonts.json -> /font/fonts.json 으로 제공됨
    try {
      const res = await fetch('/font/fonts.json', { cache: 'no-store' });
      if (res.ok) {
        const data = await res.json();
        if (Array.isArray(data)) {
          // ["A.woff2", "B.woff2"] 형태
          return data.filter((f) => /\.(?:woff2|ttf)$/i.test(f));
        }
        if (data && typeof data === 'object' && Array.isArray((data as { files?: string[] }).files)) {
          return (data as { files: string[] }).files.filter((f: string) => /\.(?:woff2|ttf)$/i.test(f));
        }
      }
    } catch {
      // 무시하고 다음 방법으로 진행
    }

    // 2) dev 서버에서 디렉터리 인덱스를 제공하는 경우 HTML 파싱 (보조 수단)
    try {
      const res = await fetch('/font/', { cache: 'no-store' });
      if (res.ok) {
        const html = await res.text();
        const matches = Array.from(html.matchAll(/href\s*=\s*"([^"]+\.(?:woff2|ttf))"/gi));
        const files = matches
          .map((m) => m[1])
          .map((href) => href.split('/').pop() as string)
          .filter(Boolean);
        if (files.length > 0) return files;
      }
    } catch {
      // 무시
    }

    // 3) 마지막 폴백: 알려진 파일명 (프로젝트에 포함된 기본 폰트)
    return ['Aritaburi.woff2', 'GowunBatang-Regular.woff2'];
  };

  // 이름 목록만 만든다. 폰트 파일은 fontLoader가 필요할 때만 받는다.
  const loadFontsFromDirectory = async (): Promise<FontInfo[]> => {
    try {
      const fontFiles = await getPublicFontList();
      const fontInfos = fontFiles
        .filter((fileName) => /\.(?:woff2|ttf)$/i.test(fileName))
        .map((fileName) => {
          const fontName = fileName.replace(/\.(?:woff2|ttf)$/i, '');
          return {
            name: fontName,
            displayName: getFontDisplayName(fontName),
            fileName,
            path: `/font/${fileName}`,
          };
        });

      fontLoader.register(fontInfos);
      return orderPopularFontsFirst(fontInfos);
    } catch (err) {
      throw new Error(`폰트를 불러오는데 실패했습니다: ${err}`);
    }
  };

  useEffect(() => {
    const loadFonts = async () => {
      try {
        setIsLoading(true);
        setError(null);
        const loadedFonts = await loadFontsFromDirectory();
        setFonts(loadedFonts);
      } catch (err) {
        setError(err instanceof Error ? err.message : '알 수 없는 오류가 발생했습니다');
      } finally {
        setIsLoading(false);
      }
    };

    loadFonts();
  }, []);

  return {
    fonts,
    isLoading,
    error,
    getFontNames: () => fonts.map(font => font.name)
  };
};
