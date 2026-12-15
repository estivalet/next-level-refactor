import { describe, expect, it } from 'vitest';
import { gamelistRelPath, parseGamelist } from './parseGamelist.ts';

const xml = (games: string) =>
  `<?xml version="1.0" encoding="UTF-8"?>\n<gameList>\n${games}\n</gameList>\n`;

describe('parseGamelist', () => {
  it('FR-LIB-11, US-C15: reads each game with the details it has', () => {
    const entries = parseGamelist(
      xml(`
  <game id="1" source="ScreenScraper.fr">
    <path>./pacman.zip</path>
    <name>Pac-Man</name>
    <desc>Eat the dots.</desc>
    <releasedate>19800101T000000</releasedate>
    <developer>Namco</developer>
    <publisher>Midway</publisher>
    <genre>Maze</genre>
    <players>1-2</players>
    <region>us</region>
    <rating>0.8</rating>
    <image>./images/pacman.png</image>
    <favorite>true</favorite>
    <playcount>9</playcount>
  </game>`),
    );
    expect(entries).toEqual([
      {
        path: './pacman.zip',
        title: 'Pac-Man',
        description: 'Eat the dots.',
        year: 1980,
        developer: 'Namco',
        publisher: 'Midway',
        genre: 'Maze',
        players: '1-2',
        region: 'us',
        rating: 4,
      },
    ]);
  });

  it('FR-LIB-11: decodes entities and CDATA, and treats empty or blank tags as no value', () => {
    const [entry] =
      parseGamelist(
        xml(`<game>
    <path>./Tom &amp; Jerry.zip</path>
    <name><![CDATA[Tom & Jerry <Arcade>]]></name>
    <desc/>
    <genre>   </genre>
    <developer>&#233;tude &#x263A;</developer>
  </game>`),
      ) ?? [];
    expect(entry).toEqual({
      path: './Tom & Jerry.zip',
      title: 'Tom & Jerry <Arcade>',
      developer: 'étude ☺',
    });
  });

  it('FR-LIB-11: a game without a path is kept with a null path; comments and folders are ignored', () => {
    const entries = parseGamelist(
      xml(`<!-- <game><path>./commented.zip</path></game> -->
  <folder><path>./sub</path><name>Sub</name></folder>
  <game><name>No path</name></game>
  <game/>`),
    );
    expect(entries).toEqual([{ path: null, title: 'No path' }, { path: null }]);
  });

  it('FR-LIB-11: a year or rating out of range is left out', () => {
    const entries = parseGamelist(
      xml(`<game><path>a.zip</path><releasedate>19??</releasedate><rating>7</rating></game>
  <game><path>b.zip</path><releasedate>1801</releasedate><rating>-1</rating></game>
  <game><path>c.zip</path><releasedate>1999</releasedate><rating>1</rating></game>`),
    );
    expect(entries).toEqual([
      { path: 'a.zip' },
      { path: 'b.zip' },
      { path: 'c.zip', year: 1999, rating: 5 },
    ]);
  });

  it('FR-LIB-11: long values are cut to what Edit details accepts', () => {
    const [entry] =
      parseGamelist(xml(`<game><path>a.zip</path><name>${'x'.repeat(400)}</name></game>`)) ?? [];
    expect(entry?.title).toHaveLength(300);
  });

  it('FR-LIB-11: a file without <gameList> is not a gamelist', () => {
    expect(parseGamelist('<LaunchBox><Game/></LaunchBox>')).toBeNull();
    expect(parseGamelist('not xml')).toBeNull();
    expect(parseGamelist('\uFEFF<gameList></gameList>')).toEqual([]);
    expect(parseGamelist('<gameList/>')).toEqual([]);
  });
});

describe('gamelistRelPath', () => {
  it('FR-LIB-11, US-C15: a path relative to the system folder, with forward slashes', () => {
    expect(gamelistRelPath('./pacman.zip')).toBe('pacman.zip');
    expect(gamelistRelPath('.\\! Hacks\\x.zip')).toBe('! Hacks/x.zip');
    expect(gamelistRelPath('sub//./y.zip')).toBe('sub/y.zip');
    expect(gamelistRelPath('  ./z.zip ')).toBe('z.zip');
  });

  it('FR-LIB-11, US-C15: a path outside the system folder is refused', () => {
    expect(gamelistRelPath('../other/x.zip')).toBeNull();
    expect(gamelistRelPath('./a/../../x.zip')).toBeNull();
    expect(gamelistRelPath('C:\\Roms\\mame\\x.zip')).toBeNull();
    expect(gamelistRelPath('/home/pi/roms/x.zip')).toBeNull();
    expect(gamelistRelPath('\\\\server\\x.zip')).toBeNull();
    expect(gamelistRelPath('./')).toBeNull();
  });
});
