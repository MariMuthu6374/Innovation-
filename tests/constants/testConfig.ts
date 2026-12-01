import * as path from 'path';

export const TEST_DATA_DIR = path.resolve(__dirname, '../../test-data');
export const REPORTS_DIR = path.resolve(__dirname, '../../reports');
export const SCREENSHOTS_DIR = path.resolve(__dirname, '../../screenshots');

export interface EnvironmentConfig {
  baseUrl: string;
  timeout: number;
}

export const ENV_CONFIG: EnvironmentConfig = {
  baseUrl: process.env.BASE_URL || 'https://qa.example.com/',
  timeout: 30_000,
};

