import { Composition } from 'remotion';
import { Video } from './Video';
import data from './data.json';

export const Root = () => (
  <Composition id="Setup" component={Video} durationInFrames={data.totalFrames} fps={data.fps} width={1920} height={1080} />
);
