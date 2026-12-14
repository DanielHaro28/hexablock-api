import { Controller, Get, Header } from '@nestjs/common';
import { Public } from '../../../common/presentation/public.js';
import { ADMIN_PANEL_CSS } from './panel/admin-panel.css.js';
import { ADMIN_PANEL_HTML } from './panel/admin-panel.html.js';
import { ADMIN_PANEL_JS } from './panel/admin-panel.js.js';

/**
 * Serves the static read-only HexaBlock Admin SPA at `/admin` (issue #125).
 * No credentials, tokens, or database data are embedded in these static assets.
 */
@Controller('admin')
@Public()
export class AdminPanelController {
  @Get()
  @Header('Content-Type', 'text/html; charset=utf-8')
  @Header('Cache-Control', 'no-store')
  index(): string {
    return ADMIN_PANEL_HTML;
  }

  @Get('styles.css')
  @Header('Content-Type', 'text/css; charset=utf-8')
  styles(): string {
    return ADMIN_PANEL_CSS;
  }

  @Get('app.js')
  @Header('Content-Type', 'application/javascript; charset=utf-8')
  script(): string {
    return ADMIN_PANEL_JS;
  }
}
