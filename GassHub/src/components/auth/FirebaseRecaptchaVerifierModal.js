/**
 * Fork of expo-firebase-recaptcha's modal: the stock modal uses RN SafeAreaView with no
 * backgroundColor, so on Android the system/nav inset and WebView edges can show the
 * underlying screen (black) as a band at the bottom. White fill + safe-area-context fixes that.
 */
import { CodedError } from 'expo-modules-core';
import * as React from 'react';
import {
  StyleSheet,
  Button,
  View,
  Text,
  Modal,
  ActivityIndicator,
  Platform,
  StatusBar,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { FirebaseRecaptcha } from 'expo-firebase-recaptcha';

const SHEET_WHITE = '#FFFFFF';

export default class FirebaseRecaptchaVerifierModal extends React.Component {
  static defaultProps = {
    title: 'reCAPTCHA',
    cancelLabel: 'Cancel',
  };

  state = {
    visible: false,
    visibleLoaded: false,
    invisibleLoaded: false,
    invisibleVerify: false,
    invisibleKey: 1,
    resolve: undefined,
    reject: undefined,
  };

  static getDerivedStateFromProps(props, state) {
    if (!props.attemptInvisibleVerification && state.invisibleLoaded) {
      return {
        invisibleLoaded: false,
        invisibleVerify: false,
      };
    }
    return null;
  }

  get type() {
    return 'recaptcha';
  }

  async verify() {
    return new Promise((resolve, reject) => {
      if (this.props.attemptInvisibleVerification) {
        this.setState({
          invisibleVerify: true,
          resolve,
          reject,
        });
      } else {
        this.setState({
          visible: true,
          visibleLoaded: false,
          resolve,
          reject,
        });
      }
    });
  }

  _reset() {}

  onVisibleLoad = () => {
    this.setState({ visibleLoaded: true });
  };

  onInvisibleLoad = () => {
    this.setState({ invisibleLoaded: true });
  };

  onFullChallenge = async () => {
    this.setState({
      invisibleVerify: false,
      visible: true,
    });
  };

  onError = () => {
    const { reject } = this.state;
    if (reject) {
      reject(new CodedError('ERR_FIREBASE_RECAPTCHA_ERROR', 'Failed to load reCAPTCHA'));
    }
    this.setState({
      visible: false,
      invisibleVerify: false,
    });
  };

  onVerify = (token) => {
    const { resolve } = this.state;
    if (resolve) {
      resolve(token);
    }
    this.setState((state) => ({
      visible: false,
      invisibleVerify: false,
      invisibleLoaded: false,
      invisibleKey: state.invisibleKey + 1,
    }));
  };

  cancel = () => {
    const { reject } = this.state;
    if (reject) {
      reject(new CodedError('ERR_FIREBASE_RECAPTCHA_CANCEL', 'Cancelled by user'));
    }
    this.setState({ visible: false });
  };

  onDismiss = () => {
    if (this.state.visible) {
      this.cancel();
    }
  };

  render() {
    const { title, cancelLabel, attemptInvisibleVerification, ...otherProps } = this.props;
    const { visible, visibleLoaded, invisibleLoaded, invisibleVerify, invisibleKey } = this.state;

    const webStyle = [styles.content, { backgroundColor: SHEET_WHITE }];

    return (
      <View style={styles.container}>
        {attemptInvisibleVerification && (
          <FirebaseRecaptcha
            {...otherProps}
            key={`invisible${invisibleKey}`}
            style={styles.invisible}
            onLoad={this.onInvisibleLoad}
            onError={this.onError}
            onVerify={this.onVerify}
            onFullChallenge={this.onFullChallenge}
            invisible
            verify={invisibleLoaded && invisibleVerify}
          />
        )}
        <Modal
          visible={visible}
          animationType="slide"
          presentationStyle={Platform.OS === 'ios' ? 'pageSheet' : 'fullScreen'}
          onRequestClose={this.cancel}
          onDismiss={this.onDismiss}
          statusBarTranslucent={false}
        >
          <View style={styles.modalRoot}>
            {Platform.OS === 'android' ? (
              <StatusBar barStyle="dark-content" backgroundColor={SHEET_WHITE} translucent={false} />
            ) : null}
            <SafeAreaView style={styles.modalContainer} edges={['top', 'right', 'left', 'bottom']}>
              <View style={styles.header}>
                <Text style={styles.title}>{title}</Text>
                <View style={styles.cancel}>
                  <Button
                    title={cancelLabel || FirebaseRecaptchaVerifierModal.defaultProps.cancelLabel}
                    onPress={this.cancel}
                  />
                </View>
              </View>
              <View style={styles.contentWrap}>
                <FirebaseRecaptcha
                  {...otherProps}
                  style={webStyle}
                  onLoad={this.onVisibleLoad}
                  onError={this.onError}
                  onVerify={this.onVerify}
                />
                {!visibleLoaded ? (
                  <View style={styles.loader}>
                    <ActivityIndicator size="large" color="#666" />
                  </View>
                ) : null}
              </View>
            </SafeAreaView>
          </View>
        </Modal>
      </View>
    );
  }
}

const styles = StyleSheet.create({
  container: {
    width: 0,
    height: 0,
  },
  invisible: {
    width: 300,
    height: 300,
  },
  modalRoot: {
    flex: 1,
    backgroundColor: SHEET_WHITE,
  },
  modalContainer: {
    flex: 1,
    backgroundColor: SHEET_WHITE,
  },
  header: {
    backgroundColor: '#FBFBFB',
    height: 44,
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    borderBottomColor: '#CECECE',
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  cancel: {
    position: 'absolute',
    left: 8,
    justifyContent: 'center',
  },
  title: {
    fontWeight: 'bold',
    color: '#000',
  },
  contentWrap: {
    flex: 1,
    backgroundColor: SHEET_WHITE,
  },
  content: {
    flex: 1,
  },
  loader: {
    ...StyleSheet.absoluteFillObject,
    paddingTop: 20,
    justifyContent: 'flex-start',
    alignItems: 'center',
    backgroundColor: SHEET_WHITE,
  },
});
