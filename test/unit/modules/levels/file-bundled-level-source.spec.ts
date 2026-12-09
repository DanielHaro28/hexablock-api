import { describe, it } from '@jest/globals';
import { BundledLevelFilesTestApi } from '../../../support/api/bundled-level-files.test-api.js';

describe('D-61 · FileBundledLevelSource', () => {
  it('should_read_every_json_file_of_the_folders_ordered_by_path', async () => {
    // Arrange
    const copy = new BundledLevelFilesTestApi()
      .givenTheFile('hexa-sort/sort-any-001.json', '{"id":"sort-any-001"}')
      .givenTheFile('hexa-fit/fit-hex-002.json', '{"id":"fit-hex-002"}')
      .givenTheFile('hexa-fit/fit-hex-001.json', '{"id":"fit-hex-001"}')
      .givenTheFile('hexa-fit/notes.txt', 'not a level');

    // Act
    await copy.whenTheCopyIsRead();

    // Assert
    copy.thenTheFilesAre(
      { path: 'hexa-fit/fit-hex-001.json', content: { id: 'fit-hex-001' } },
      { path: 'hexa-fit/fit-hex-002.json', content: { id: 'fit-hex-002' } },
      { path: 'hexa-sort/sort-any-001.json', content: { id: 'sort-any-001' } },
    );
  });

  it('should_name_the_file_when_it_is_not_json', async () => {
    // Arrange
    const copy = new BundledLevelFilesTestApi().givenTheFile(
      'hexa-fit/fit-hex-001.json',
      '{"id": ',
    );

    // Act
    await copy.whenTheCopyIsRead();

    // Assert
    copy.thenItRejectsTheFileWith('hexa-fit/fit-hex-001.json#', 'invalid-json');
  });

  it('should_answer_no_files_when_the_folder_is_empty', async () => {
    // Arrange: the folder exists but has no levels
    const copy = new BundledLevelFilesTestApi().givenAnEmptyFolder();

    // Act
    await copy.whenTheCopyIsRead();

    // Assert
    copy.thenNoFilesAreRead();
  });
});
