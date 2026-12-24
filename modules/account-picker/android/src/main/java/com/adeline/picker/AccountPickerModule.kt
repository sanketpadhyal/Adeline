package com.adeline.picker

import android.accounts.Account
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.os.Build
import android.os.PowerManager
import android.provider.Settings
import androidx.credentials.CredentialManager
import androidx.credentials.GetCredentialRequest
import androidx.credentials.exceptions.GetCredentialCancellationException
import androidx.credentials.exceptions.NoCredentialException
import com.google.android.libraries.identity.googleid.GetGoogleIdOption
import com.google.android.libraries.identity.googleid.GetSignInWithGoogleOption
import com.google.android.libraries.identity.googleid.GoogleIdTokenCredential
import com.google.android.gms.auth.GoogleAuthUtil
import expo.modules.kotlin.Promise
import expo.modules.kotlin.functions.Coroutine
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

private const val REQUEST_BATTERY_OPT = 4091

class AccountPickerModule : Module() {
  private var batteryPromise: Promise? = null

  override fun definition() = ModuleDefinition {
    Name("AdelineAccountPicker")

    OnActivityResult { _, (requestCode, _, _) ->
      if (requestCode == REQUEST_BATTERY_OPT) {
        val pending = batteryPromise
        batteryPromise = null
        val context = appContext.reactContext
        val pm = context?.getSystemService(Context.POWER_SERVICE) as? PowerManager
        val ignoring = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M && context != null) {
          pm?.isIgnoringBatteryOptimizations(context.packageName) ?: false
        } else {
          true
        }
        pending?.resolve(ignoring)
      }
    }

    AsyncFunction("isIgnoringBatteryOptimizations") {
      val context = appContext.reactContext ?: return@AsyncFunction true
      if (Build.VERSION.SDK_INT < Build.VERSION_CODES.M) return@AsyncFunction true
      val pm = context.getSystemService(Context.POWER_SERVICE) as? PowerManager ?: return@AsyncFunction true
      pm.isIgnoringBatteryOptimizations(context.packageName)
    }

    AsyncFunction("requestIgnoreBatteryOptimizations") { promise: Promise ->
      val activity = appContext.currentActivity
      if (activity == null || Build.VERSION.SDK_INT < Build.VERSION_CODES.M) {
        promise.resolve(true)
        return@AsyncFunction
      }
      val pm = activity.getSystemService(Context.POWER_SERVICE) as? PowerManager
      if (pm?.isIgnoringBatteryOptimizations(activity.packageName) == true) {
        promise.resolve(true)
        return@AsyncFunction
      }
      batteryPromise?.resolve(false)
      batteryPromise = promise
      try {
        val intent = Intent(Settings.ACTION_REQUEST_IGNORE_BATTERY_OPTIMIZATIONS).apply {
          data = Uri.parse("package:${activity.packageName}")
        }
        activity.startActivityForResult(intent, REQUEST_BATTERY_OPT)
      } catch (_: Exception) {
        batteryPromise = null
        promise.resolve(false)
      }
    }

    AsyncFunction("choose") Coroutine { clientId: String ->
      val activity = checkNotNull(appContext.currentActivity)
      val manager = CredentialManager.create(activity)
      val option = GetGoogleIdOption.Builder()
        .setServerClientId(clientId)
        .setFilterByAuthorizedAccounts(false)
        .setAutoSelectEnabled(false)
        .build()
      try {
        val response = try {
          manager.getCredential(activity, GetCredentialRequest(listOf(option)))
        } catch (_: NoCredentialException) {
          val signIn = GetSignInWithGoogleOption.Builder(clientId).build()
          manager.getCredential(activity, GetCredentialRequest(listOf(signIn)))
        }
        val credential = response.credential
        check(credential.type == GoogleIdTokenCredential.TYPE_GOOGLE_ID_TOKEN_CREDENTIAL)
        val googleCredential = GoogleIdTokenCredential.createFrom(credential.data)
        val account = Account(googleCredential.id, "com.google")
        val accessToken = GoogleAuthUtil.getToken(activity, account, "oauth2:openid email profile")
        mapOf("idToken" to googleCredential.idToken, "accessToken" to accessToken)
      } catch (_: GetCredentialCancellationException) {
        null
      }
    }
  }
}
