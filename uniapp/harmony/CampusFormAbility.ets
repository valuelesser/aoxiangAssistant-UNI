import { Want } from '@kit.AbilityKit'
import { BusinessError } from '@kit.BasicServicesKit'
import { FormExtensionAbility, formBindingData, formInfo, formProvider } from '@kit.FormKit'
import { hilog } from '@kit.PerformanceAnalysisKit'
import { cardData, readCardSnapshot } from './cards'

export default class CampusFormAbility extends FormExtensionAbility {
  onAddForm(want: Want): formBindingData.FormBindingData {
    const name = String(want.parameters?.[formInfo.FormParam.NAME_KEY] ?? 'Overview')
    return cardData(readCardSnapshot(this.context.filesDir), name)
  }

  onUpdateForm(id: string): void {
    void formProvider.getPublishedRunningFormInfoById(id)
      .then(form => formProvider.updateForm(id, cardData(readCardSnapshot(this.context.filesDir), form.formName)))
      .catch((error: BusinessError) => {
        hilog.warn(0x0001, 'AoxiangCards', 'Scheduled widget update failed: %{public}d', error.code ?? 0)
      })
  }
}
