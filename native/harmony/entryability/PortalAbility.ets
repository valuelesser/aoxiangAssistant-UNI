import { UIAbility } from '@kit.AbilityKit';
import { window } from '@kit.ArkUI';
import { finishPortal, getPortalRequestId } from './EducationPortal';

export default class PortalAbility extends UIAbility {
  private requestId: number = getPortalRequestId();

  onWindowStageCreate(stage: window.WindowStage): void {
    stage.loadContent('pages/EducationPortal').catch(() => {
      finishPortal(this.requestId, 'error:无法打开教务登录窗口。');
      void this.context.terminateSelf().catch(() => {});
    });
  }

  onDestroy(): void {
    finishPortal(this.requestId, 'cancel');
  }
}
