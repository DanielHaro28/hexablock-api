import { afterEach, describe, it } from '@jest/globals';
import { PlatformHttpTestApi } from '../support/api/platform-http.test-api.js';

let api: PlatformHttpTestApi | undefined;

afterEach(async () => {
  await api?.close();
  api = undefined;
});

describe('RF-92 · GET /health', () => {
  it('should_answer_200_ok_as_the_contract_says_when_the_database_is_available', async () => {
    // Arrange
    api = await PlatformHttpTestApi.start({ databaseAvailable: true });

    // Act
    await api.whenTheHealthIsChecked();

    // Assert
    api.thenTheAnswerIs(200);
    api.thenTheBodyIs({ status: 'ok' });
    api.thenItMeetsTheContract();
  });

  it('should_answer_503_service_unavailable_as_the_contract_says_when_the_database_is_down', async () => {
    // Arrange
    api = await PlatformHttpTestApi.start({ databaseAvailable: false });

    // Act
    await api.whenTheHealthIsChecked();

    // Assert
    api.thenTheAnswerIsAProblem(503, 'service-unavailable');
    api.thenItMeetsTheContract();
  });

  it('should_not_prefix_health_with_v1_when_the_route_is_called', async () => {
    // Arrange
    api = await PlatformHttpTestApi.start({ databaseAvailable: true });

    // Act
    await api.whenTheRouteIsCalled('/v1/health');

    // Assert
    api.thenTheAnswerIs(404);
  });
});

describe('TEC-05 · Swagger in /docs is generated from openapi.yaml', () => {
  it('should_serve_every_route_of_the_contract_when_the_document_is_requested', async () => {
    // Arrange
    api = await PlatformHttpTestApi.start();

    // Act
    await api.whenTheApiDocumentIsRequested();

    // Assert
    api.thenTheAnswerIs(200);
    api.thenTheDocumentHasEveryRouteOfTheContract();
  });

  it('should_serve_swagger_ui_without_authentication_when_docs_is_requested', async () => {
    // Arrange
    api = await PlatformHttpTestApi.start();

    // Act
    await api.whenTheDocsPageIsRequested();

    // Assert
    api.thenTheAnswerIs(200);
    api.thenTheAnswerIsAPage();
  });

  it('should_allow_inline_scripts_only_on_docs_when_the_policies_are_compared', async () => {
    // Arrange
    api = await PlatformHttpTestApi.start();

    // Act
    await api.whenTheDocsPageAndARouteOfTheApiAreRequested();

    // Assert
    api.thenOnlyTheDocsAllowInlineScripts();
  });
});
