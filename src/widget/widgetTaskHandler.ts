import { registerWidgetTaskHandler } from 'react-native-android-widget';
import React from 'react';
import { openExpoDb } from '../db/expoDb';
import { widgetRepo } from '../db/repositories/widget';
import { QotdWidgetDark, QotdWidgetLight } from './QotdWidget';

/** Name must match the `name` field in app.json plugin config. */
const WIDGET_NAME = 'QotdWidget';

/**
 * Headless task handler for the Question-of-the-Day Android widget.
 * Registered once at app startup via side-effect import in _layout.tsx.
 * Never surfaces private content (R5): widgetRepo.nextDuePublicCard filters by is_private = 0.
 */
registerWidgetTaskHandler(async ({ widgetInfo, widgetAction, renderWidget }) => {
  if (widgetInfo.widgetName !== WIDGET_NAME || widgetAction === 'WIDGET_DELETED') return;

  let question: string | null = null;
  const db = await openExpoDb();
  try {
    const card = await widgetRepo.nextDuePublicCard(db);
    question = card?.question ?? null;
  } finally {
    await db.close();
  }

  renderWidget({
    light: React.createElement(QotdWidgetLight, { question }),
    dark: React.createElement(QotdWidgetDark, { question }),
  });
});
