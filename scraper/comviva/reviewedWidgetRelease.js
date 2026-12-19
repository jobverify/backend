const widgetURL='https://jobsapi.ceipal.com/APISource/widget.js'

// Each complete widget selects its finite reviewed native-program overrides.
// Primary shell/program/style pins remain intact for the historical release.
export function selectReviewedWidgetScope(nativeScope,widgetSHA256){
 if(!nativeScope?.assets||typeof widgetSHA256!=='string'||!/^[a-f0-9]{64}$/.test(widgetSHA256))return null
 const matches=[{sha256:nativeScope.assets[widgetURL]},...(nativeScope.corporateWidgetProgramReleases||[])].filter(release=>release.sha256===widgetSHA256)
 if(matches.length!==1)return null
 const overrides=matches[0].assetOverrides??{}
 if(typeof overrides!=='object'||Array.isArray(overrides)||Object.entries(overrides).some(([url,value])=>url===widgetURL||!Object.hasOwn(nativeScope.assets,url)||typeof value!=='string'||!/^[a-f0-9]{64}$/.test(value)))return null
 return{...nativeScope,assets:{...nativeScope.assets,...overrides,[widgetURL]:widgetSHA256}}
}
